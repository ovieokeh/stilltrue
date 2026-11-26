import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backupHint, needsBackup } from './safekeeping';

const now = new Date(2026, 10, 27, 9, 0);
const daysAgo = (n: number, hour = 9) => new Date(2026, 10, 27 - n, hour, 0);

test('the menu hint says how long ago the last backup was', () => {
  assert.equal(backupHint(null, now), 'Not yet');
  assert.equal(backupHint(daysAgo(0, 1), now), 'Last: today');
  assert.equal(backupHint(daysAgo(1, 23), now), 'Last: yesterday');
  assert.equal(backupHint(daysAgo(5), now), 'Last: 5 days ago');
});

test('a backup is due when there is none, or the last is a week old', () => {
  assert.equal(needsBackup(null, now), true);
  assert.equal(needsBackup(daysAgo(6), now), false);
  assert.equal(needsBackup(daysAgo(7), now), true);
});
