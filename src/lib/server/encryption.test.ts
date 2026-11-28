import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { MapDoc } from '../map/types';
import { deleteAccount, readHistory, readStoredMap, writeStoredMap } from '../sync/server/store';
import { closeDb, getDb } from './db';

const KEY_A = Buffer.alloc(32, 1).toString('base64');
const KEY_B = Buffer.alloc(32, 2).toString('base64');

let dir = '';
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'stilltrue-encryption-'));
  process.env.STILLTRUE_DATA_DIR = dir;
  process.env.STILLTRUE_ENCRYPTION_KEY = KEY_A;
});
after(async () => {
  closeDb();
  delete process.env.STILLTRUE_ENCRYPTION_KEY;
  delete process.env.STILLTRUE_ENCRYPTION_KEY_PREVIOUS;
  await rm(dir, { recursive: true, force: true });
});

const map = (texts: string[]): MapDoc => ({
  version: 1,
  title: 'Secret title',
  cards: texts.map((text, i) => ({ id: `c${i}`, col: 0, ord: i, text })),
  links: [],
});

const reopen = () => {
  closeDb();
  return getDb();
};

const addUser = (id: string) => {
  const db = getDb();
  db.exec('CREATE TABLE IF NOT EXISTS "user" (id TEXT PRIMARY KEY, email TEXT)');
  db.prepare('INSERT INTO "user" (id, email) VALUES (?, ?)').run(id, `${id}@example.com`);
};

test('maps and history are stored sealed, and read back as they were', async () => {
  addUser('ann');
  await writeStoredMap('ann', map(['I am afraid of being found out']), 0, { source: 'app' });
  await writeStoredMap('ann', map(['I am afraid of being found out', 'Second card']), 1, { source: 'assistant' });

  const raw = getDb().prepare('SELECT doc FROM map WHERE user_id = ?').get('ann') as { doc: string };
  assert.match(raw.doc, /^enc1:/);
  for (const row of getDb().prepare('SELECT doc, summary FROM map_history WHERE user_id = ?').all('ann') as { doc: string; summary: string }[]) {
    assert.match(row.doc, /^enc1:/);
    assert.match(row.summary, /^enc1:/);
  }
  // Nothing readable is left in the database file itself.
  getDb().pragma('wal_checkpoint(TRUNCATE)');
  assert.equal(readFileSync(join(dir, 'stilltrue.db')).includes('afraid of being found out'), false);

  assert.equal((await readStoredMap('ann'))?.doc.cards[0].text, 'I am afraid of being found out');
  assert.deepEqual((await readHistory('ann'))[1].summary, ['Added to Goal: “Second card”']);
});

test('a sealed value only opens for its own account', async () => {
  addUser('bob');
  await writeStoredMap('bob', map(['Bob’s card']), 0, { source: 'app' });
  const ann = getDb().prepare('SELECT doc FROM map WHERE user_id = ?').get('ann') as { doc: string };
  getDb().prepare('UPDATE map SET doc = ? WHERE user_id = ?').run(ann.doc, 'bob');
  await assert.rejects(() => readStoredMap('bob'));
  getDb().prepare('DELETE FROM map WHERE user_id = ?').run('bob');
});

test('plain rows from before encryption are sealed when the database opens', async () => {
  addUser('cat');
  getDb()
    .prepare('INSERT INTO map (user_id, doc, version, updated_at) VALUES (?, ?, ?, ?)')
    .run('cat', JSON.stringify(map(['From before encryption'])), 3, '2026-11-01T00:00:00.000Z');
  getDb()
    .prepare('INSERT INTO map_history (user_id, seq, version, at, source, summary, cards, doc) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run('cat', 1, 3, '2026-11-01T00:00:00.000Z', 'app', JSON.stringify(['Old summary']), 1, JSON.stringify(map(['From before encryption'])));
  const db = reopen();
  const raw = db.prepare('SELECT doc FROM map WHERE user_id = ?').get('cat') as { doc: string };
  assert.match(raw.doc, /^enc1:/);
  assert.equal((await readStoredMap('cat'))?.version, 3);
  assert.deepEqual((await readHistory('cat'))[0].summary, ['Old summary']);
});

test('a different master key can’t read the data, and never looks like an empty account', async () => {
  process.env.STILLTRUE_ENCRYPTION_KEY = KEY_B;
  reopen();
  await assert.rejects(() => readStoredMap('ann'), /different STILLTRUE_ENCRYPTION_KEY/);
  await assert.rejects(() => writeStoredMap('ann', map(['overwrite']), 0, { source: 'app' }));
});

test('the old master key as STILLTRUE_ENCRYPTION_KEY_PREVIOUS re-wraps data keys to the new one', async () => {
  process.env.STILLTRUE_ENCRYPTION_KEY_PREVIOUS = KEY_A;
  reopen();
  assert.equal((await readStoredMap('ann'))?.doc.cards.length, 2);
  // Now the previous key can go.
  delete process.env.STILLTRUE_ENCRYPTION_KEY_PREVIOUS;
  reopen();
  assert.equal((await readStoredMap('ann'))?.doc.cards.length, 2);
});

test('deleting an account removes its data key', async () => {
  deleteAccount('ann');
  assert.equal(getDb().prepare('SELECT 1 FROM account_key WHERE user_id = ?').get('ann'), undefined);
  assert.equal(await readStoredMap('ann'), null);
});
