import assert from 'node:assert/strict';
import { test } from 'node:test';
import Database from 'better-sqlite3';
import { codeHash, pruneVerification } from './verification';

test('codes are stored with a keyed hash, and old or expired codes are pruned', () => {
  const a = codeHash('secret-a', '123456');
  assert.match(a, /^hmac-v1\./);
  assert.equal(a, codeHash('secret-a', '123456'));
  assert.notEqual(a, codeHash('secret-b', '123456'));

  const db = new Database(':memory:');
  db.exec('CREATE TABLE verification (id TEXT, identifier TEXT, value TEXT, "expiresAt" TEXT)');
  const add = db.prepare('INSERT INTO verification VALUES (?, ?, ?, ?)');
  add.run('fresh', 'sign-in-otp-me@example.com', `${a}:0`, '2026-12-07T12:10:00.000Z');
  add.run('old-format', 'sign-in-otp-you@example.com', 'plainhash:0', '2026-12-07T12:10:00.000Z');
  add.run('expired', 'sign-in-otp-them@example.com', `${a}:0`, '2026-12-07T11:00:00.000Z');
  add.run('other', 'passkey-challenge', '{}', '2026-12-07T12:10:00.000Z');
  pruneVerification(db, new Date('2026-12-07T12:00:00.000Z'));
  assert.deepEqual(
    (db.prepare('SELECT id FROM verification ORDER BY id').all() as { id: string }[]).map((row) => row.id),
    ['fresh', 'other'],
  );
});
