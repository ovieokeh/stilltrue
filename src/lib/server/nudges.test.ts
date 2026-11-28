import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { MapDoc } from '../map/types';
import { deleteAccount, writeStoredMap } from '../sync/server/store';
import { closeDb, getDb } from './db';
import { getNudgeSettings, offUrl, runNudges, setNudgeSettings, turnOffWithToken } from './nudges';

let dir = '';
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'stilltrue-nudges-'));
  process.env.STILLTRUE_DATA_DIR = dir;
});
after(async () => {
  closeDb();
  await rm(dir, { recursive: true, force: true });
});

const map: MapDoc = {
  version: 1,
  title: 'Mine',
  cards: [{ id: 'a', col: 4, ord: 0, text: 'If I delegate, it will be sloppy' }],
  links: [],
  tests: [{ id: 'run1', cardId: 'a', startedAt: '2026-11-20T09:00:00.000Z', startRating: 70, events: [], endedAt: null }],
} as MapDoc;

test('one email per newly due item, at most once a day, in the daytime, until turned off', async () => {
  const db = getDb();
  db.exec('CREATE TABLE IF NOT EXISTS "user" (id TEXT PRIMARY KEY, email TEXT)');
  db.prepare('INSERT INTO "user" VALUES (?, ?)').run('me', 'me@example.com');
  await writeStoredMap('me', map, 0, { source: 'app' });
  const sent: { to: string; subject: string; text: string; headers?: Record<string, string> }[] = [];
  const send = async (message: (typeof sent)[number]) => {
    sent.push(message);
  };

  // Off by default.
  assert.equal(getNudgeSettings('me').enabled, false);
  assert.equal(await runNudges(new Date('2026-11-28T10:00:00Z'), send), 0);

  setNudgeSettings('me', { enabled: true, timeZone: 'Europe/London' });
  // 06:00 in London is too early.
  assert.equal(await runNudges(new Date('2026-11-28T06:00:00Z'), send), 0);
  // 10:00: the check-in (due since the 27th) is emailed.
  assert.equal(await runNudges(new Date('2026-11-28T10:00:00Z'), send), 1);
  assert.equal(sent[0].to, 'me@example.com');
  assert.equal(sent[0].subject, 'Your StillTrue check-in is due');
  assert.doesNotMatch(sent[0].text, /delegate|sloppy/);
  assert.match(sent[0].headers?.['List-Unsubscribe'] ?? '', /\/api\/nudges\/off\?u=me&t=/);
  // Not again the same day, nor the next day for the same item.
  assert.equal(await runNudges(new Date('2026-11-28T15:00:00Z'), send), 0);
  assert.equal(await runNudges(new Date('2026-11-29T10:00:00Z'), send), 0);

  // A wrong token does nothing; the one from the email turns them off.
  assert.equal(turnOffWithToken('me', 'nope'), false);
  const token = new URL(offUrl('me')).searchParams.get('t')!;
  assert.equal(turnOffWithToken('me', token), true);
  assert.equal(getNudgeSettings('me').enabled, false);

  // Deleting the account removes its settings.
  setNudgeSettings('me', { enabled: true, timeZone: 'Not/AZone' });
  assert.equal(getNudgeSettings('me').timeZone, 'UTC');
  deleteAccount('me');
  assert.equal(db.prepare('SELECT 1 FROM nudge_settings WHERE user_id = ?').get('me'), undefined);
});
