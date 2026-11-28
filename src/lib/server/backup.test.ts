import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import Database from 'better-sqlite3';
import { backupDir, backupToday, KEEP_DAYS, listBackups } from './backup';
import { closeDb, getDb } from './db';

let dir = '';
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'stilltrue-backup-'));
  process.env.STILLTRUE_DATA_DIR = dir;
});
after(async () => {
  closeDb();
  await rm(dir, { recursive: true, force: true });
});

test('one copy a day, readable, and only the last two weeks kept', async () => {
  getDb().prepare('INSERT INTO map (user_id, doc, version, updated_at) VALUES (?, ?, ?, ?)').run('me', '{}', 1, 'now');
  const now = new Date('2026-11-28T03:00:00Z');

  const path = await backupToday(now);
  assert.ok(path && existsSync(path));
  // A second run the same day makes nothing new.
  assert.equal(await backupToday(now), null);

  // The copy is a working database with the data in it.
  const copy = new Database(path, { readonly: true });
  assert.equal((copy.prepare('SELECT version FROM map WHERE user_id = ?').get('me') as { version: number }).version, 1);
  copy.close();

  // Old copies age out on the next day's run.
  writeFileSync(join(backupDir(), 'stilltrue-2026-11-01.db'), '');
  writeFileSync(join(backupDir(), 'stilltrue-2026-11-16.db'), '');
  writeFileSync(join(backupDir(), 'notes.txt'), '');
  await backupToday(new Date('2026-11-29T03:00:00Z'));
  assert.deepEqual(listBackups(), ['stilltrue-2026-11-29.db', 'stilltrue-2026-11-28.db', 'stilltrue-2026-11-16.db']);
  assert.equal(KEEP_DAYS, 14);
  assert.ok(existsSync(join(backupDir(), 'notes.txt')));
});

test('retention runs when today’s backup exists and when making a backup fails', async (t) => {
  const expired = join(backupDir(), 'stilltrue-2026-11-01.db');
  const partial = `${expired}.partial`;
  writeFileSync(expired, '');
  writeFileSync(partial, '');
  assert.equal(await backupToday(new Date('2026-11-29T12:00:00Z')), null);
  assert.equal(existsSync(expired), false);
  assert.equal(existsSync(partial), false);

  writeFileSync(expired, '');
  let failedCopy = '';
  t.mock.method(getDb(), 'backup', async (path: string) => {
    failedCopy = path;
    writeFileSync(path, 'unfinished backup');
    throw new Error('backup failed');
  });
  await assert.rejects(backupToday(new Date('2026-11-30T12:00:00Z')), /backup failed/);
  assert.equal(existsSync(expired), false);
  assert.ok(failedCopy);
  assert.equal(existsSync(failedCopy), false);
});
