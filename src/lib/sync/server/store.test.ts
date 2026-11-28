import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { MapDoc } from '../../map/types';
import { restoreMarker } from '../../server/account-deletions';
import { closeDb, finishPendingRestore, getDb } from '../../server/db';
import { deleteAccount, readHistory, readSnapshot, readStoredMap, restoreSnapshot, writeStoredMap } from './store';

let dir = '';
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'stilltrue-store-'));
  process.env.STILLTRUE_DATA_DIR = dir;
  // Stand-ins for the tables Better Auth makes.
  getDb().exec(`
    CREATE TABLE "user" (id TEXT PRIMARY KEY, email TEXT);
    CREATE TABLE "session" (id TEXT PRIMARY KEY, "userId" TEXT);
    CREATE TABLE "account" (id TEXT PRIMARY KEY, "userId" TEXT);
    CREATE TABLE "passkey" (id TEXT PRIMARY KEY, "userId" TEXT);
  `);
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

const addUser = (id: string, email = `${id}@example.com`) =>
  getDb().prepare('INSERT INTO "user" (id, email) VALUES (?, ?)').run(id, email);

test('versions, app sessions, assistant changes and restores all land in the history', async () => {
  const me = 'user-a';
  addUser(me);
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
  addUser('user-b');
  addUser('user-c');
  await writeStoredMap('user-b', map('B', ['bee']), 0, { source: 'app' });
  assert.equal((await readStoredMap('user-b'))!.doc.title, 'B');
  assert.equal(await readStoredMap('user-c'), null);
  assert.equal((await readHistory('user-c')).length, 0);
});

test('the owner inherits the legacy map once and deletion clears its files after an owner email change', async () => {
  // The pre-accounts files: map.json and history/.
  await writeFile(join(dir, 'map.json'), JSON.stringify({ doc: map('Old', ['legacy']), version: 7, updatedAt: '2026-11-20T00:00:00.000Z' }));
  await mkdir(join(dir, 'history'));
  await writeFile(join(dir, 'history', 'index.json'), JSON.stringify([{ seq: 1, version: 7, at: '2026-11-20T00:00:00.000Z', source: 'app', summary: ['x'], cards: 1 }]));
  await writeFile(join(dir, 'history', '1.json'), JSON.stringify(map('Old', ['legacy'])));
  addUser('owner', 'Me@Example.com');
  process.env.STILLTRUE_OWNER_EMAIL = 'me@example.com';

  const stored = await readStoredMap('owner');
  assert.equal(stored?.doc.title, 'Old');
  assert.equal(stored?.version, 7);
  assert.equal((await readHistory('owner')).length, 1);
  assert.equal(existsSync(join(dir, 'map.json')), false);
  assert.equal(existsSync(join(dir, 'map.imported.json')), true);
  // Someone else never gets it.
  assert.equal(await readStoredMap('user-d'), null);

  addUser('next-owner');
  process.env.STILLTRUE_OWNER_EMAIL = 'next-owner@example.com';
  deleteAccount('next-owner');
  assert.ok(existsSync(join(dir, 'map.imported.json')));
  assert.ok(existsSync(join(dir, 'history.imported')));
  deleteAccount('owner');
  assert.equal(existsSync(join(dir, 'map.imported.json')), false);
  assert.equal(existsSync(join(dir, 'history.imported')), false);
  delete process.env.STILLTRUE_OWNER_EMAIL;
});

test('deleting an account removes its map, history, sessions and passkeys, and nobody else’s', async () => {
  const db = getDb();
  for (const who of ['gone', 'stays']) {
    addUser(who);
    for (const table of ['session', 'account', 'passkey']) db.prepare(`INSERT INTO "${table}" (id, "userId") VALUES (?, ?)`).run(`${table}-${who}`, who);
    await writeStoredMap(who, map(who, ['one']), 0, { source: 'app' });
  }

  deleteAccount('gone');

  assert.deepEqual(await writeStoredMap('gone', map('Late edit', ['one']), 0), { ok: false, accountMissing: true });
  assert.equal(await readStoredMap('gone'), null);
  assert.deepEqual(await readHistory('gone'), []);
  const count = (table: string, column: string, who: string) =>
    (db.prepare(`SELECT count(*) AS n FROM "${table}" WHERE "${column}" = ?`).get(who) as { n: number }).n;
  for (const table of ['session', 'account', 'passkey']) assert.equal(count(table, 'userId', 'gone'), 0);
  assert.equal(count('user', 'id', 'gone'), 0);

  assert.equal((await readStoredMap('stays'))?.doc.title, 'stays');
  assert.equal(count('session', 'userId', 'stays'), 1);
  assert.equal(count('user', 'id', 'stays'), 1);
});

test('restoring an old backup replays account deletions and revokes every restored session', async () => {
  addUser('deleted-after-backup');
  const db = getDb();
  for (const table of ['session', 'account', 'passkey']) {
    db.prepare(`INSERT INTO "${table}" (id, "userId") VALUES (?, ?)`).run(table, 'deleted-after-backup');
  }
  await writeStoredMap('deleted-after-backup', map('Before deletion', ['one']), 0);
  const backup = join(dir, 'pre-deletion.db');
  await db.backup(backup);
  deleteAccount('deleted-after-backup');
  closeDb();

  await writeFile(restoreMarker(), '');
  await copyFile(backup, join(dir, 'stilltrue.db'));
  const log = join(dir, 'account-deletions.db');
  await rename(log, `${log}.saved`);
  assert.throws(() => finishPendingRestore());
  assert.ok(existsSync(restoreMarker()));
  await rename(`${log}.saved`, log);

  finishPendingRestore();
  assert.equal(existsSync(restoreMarker()), false);
  assert.equal(await readStoredMap('deleted-after-backup'), null);
  assert.deepEqual(await readHistory('deleted-after-backup'), []);
  const restored = getDb();
  for (const table of ['account', 'passkey']) {
    assert.equal(restored.prepare(`SELECT id FROM "${table}" WHERE "userId" = ?`).get('deleted-after-backup'), undefined);
  }
  assert.equal(restored.prepare('SELECT id FROM "user" WHERE id = ?').get('deleted-after-backup'), undefined);
  assert.deepEqual(restored.prepare('SELECT id FROM "session"').all(), []);
  assert.equal((await readStoredMap('stays'))?.doc.title, 'stays');
  assert.ok(restored.prepare('SELECT id FROM "passkey" WHERE "userId" = ?').get('stays'));

  // Ordinary restarts keep sessions issued after recovery.
  restored.prepare('INSERT INTO "session" (id, "userId") VALUES (?, ?)').run('new-session', 'stays');
  closeDb();
  assert.ok(getDb().prepare('SELECT id FROM "session" WHERE id = ?').get('new-session'));
});
