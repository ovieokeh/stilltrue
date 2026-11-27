import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { MapDoc } from '../../map/types';
import { closeDb, getDb } from '../../server/db';
import { readHistory, readSnapshot, readStoredMap, restoreSnapshot, writeStoredMap } from './store';

let dir = '';
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'stilltrue-store-'));
  process.env.STILLTRUE_DATA_DIR = dir;
});
after(async () => {
  closeDb();
  await rm(dir, { recursive: true, force: true });
});

const map = (title: string, texts: string[]): MapDoc => ({
  version: 1,
  title,
  cards: texts.map((text, i) => ({ id: `c${i}`, col: 1, ord: i, text })),
  links: [],
});

test('versions, app sessions, assistant changes and restores all land in the history', async () => {
  const me = 'user-a';
  assert.equal((await writeStoredMap(me, map('A', ['one']), 0, { source: 'app' })).ok, true);
  // A stale write is refused.
  assert.equal((await writeStoredMap(me, map('A', ['stale']), 0, { source: 'app' })).ok, false);
  // App edits close together merge into one session after the first entry…
  await writeStoredMap(me, map('A', ['one', 'two']), 1, { source: 'app' });
  await writeStoredMap(me, map('A', ['one', 'two', 'three']), 2, { source: 'app' });
  let history = await readHistory(me);
  assert.equal(history.length, 2);
  assert.deepEqual(history[1].summary, ['Added to Instead: “two”', 'Added to Instead: “three”']);

  // …while an assistant change is its own entry.
  await writeStoredMap(me, map('A', ['one', 'two', 'three', 'four']), 3, { source: 'assistant' });
  history = await readHistory(me);
  assert.equal(history.length, 3);
  assert.equal(history[2].source, 'assistant');

  // Restoring #1 is a new version, and the snapshot it came from is untouched.
  assert.equal((await restoreSnapshot(me, 1))?.ok, true);
  assert.deepEqual((await readStoredMap(me))!.doc.cards.map((c) => c.text), ['one']);
  history = await readHistory(me);
  assert.equal(history.length, 4);
  assert.equal(history[3].source, 'restore');
  assert.match(history[3].summary[0], /^Restored the map to #1/);
  assert.deepEqual((await readSnapshot(me, 3))!.cards.map((c) => c.text), ['one', 'two', 'three', 'four']);
  assert.equal(await restoreSnapshot(me, 99), null);
});

test('each account has its own map', async () => {
  await writeStoredMap('user-b', map('B', ['bee']), 0, { source: 'app' });
  assert.equal((await readStoredMap('user-b'))!.doc.title, 'B');
  assert.equal(await readStoredMap('user-c'), null);
  assert.equal((await readHistory('user-c')).length, 0);
});

test('the owner inherits the map from before accounts, once', async () => {
  // The pre-accounts files: map.json and history/.
  await writeFile(join(dir, 'map.json'), JSON.stringify({ doc: map('Old', ['legacy']), version: 7, updatedAt: '2026-11-20T00:00:00.000Z' }));
  await mkdir(join(dir, 'history'));
  await writeFile(join(dir, 'history', 'index.json'), JSON.stringify([{ seq: 1, version: 7, at: '2026-11-20T00:00:00.000Z', source: 'app', summary: ['x'], cards: 1 }]));
  await writeFile(join(dir, 'history', '1.json'), JSON.stringify(map('Old', ['legacy'])));
  // An owner account (the accounts table is normally made by Better Auth).
  getDb().exec("CREATE TABLE IF NOT EXISTS user (id TEXT PRIMARY KEY, email TEXT); INSERT INTO user VALUES ('owner', 'Me@Example.com');");
  process.env.STILLTRUE_OWNER_EMAIL = 'me@example.com';

  const stored = await readStoredMap('owner');
  assert.equal(stored?.doc.title, 'Old');
  assert.equal(stored?.version, 7);
  assert.equal((await readHistory('owner')).length, 1);
  assert.equal(existsSync(join(dir, 'map.json')), false);
  assert.equal(existsSync(join(dir, 'map.imported.json')), true);
  // Someone else never gets it.
  assert.equal(await readStoredMap('user-d'), null);
  delete process.env.STILLTRUE_OWNER_EMAIL;
});
