import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MapDoc } from '../map/types';
import { dueItems, isTimeZone, localDate, localHour, nudgeEmail } from './due';

const doc = (startedAt: string, when: string | null): MapDoc =>
  ({
    version: 1,
    title: 'Mine',
    cards: [{ id: 'a', col: 4, ord: 0, text: 'If I delegate, it will be sloppy' }],
    links: [],
    tests: [
      {
        id: 'run1',
        cardId: 'a',
        startedAt,
        startRating: 70,
        endedAt: null,
        events: when !== null ? [{ id: 't1', type: 'test', at: startedAt, plan: { action: 'Hand over the report', expect: '', when, cue: '' } }] : [],
      },
    ],
  }) as unknown as MapDoc;

test('check-ins are due a week after the start, and planned tests on their day, in the person’s time zone', () => {
  const now = new Date('2026-11-28T23:30:00Z');
  // Started 8 days ago: the check-in is due. The test is planned for the 29th.
  const items = dueItems(doc('2026-11-20T09:00:00Z', '2026-11-29'), now, 'UTC');
  assert.deepEqual(items, [{ key: 'checkin:run1:2026-11-27', kind: 'checkin' }]);
  // In Lagos it is already the 29th, so the test is due too.
  assert.deepEqual(
    dueItems(doc('2026-11-20T09:00:00Z', '2026-11-29'), now, 'Africa/Lagos').map((item) => item.kind),
    ['checkin', 'test'],
  );
  // Started 2 days ago, nothing planned: nothing is due.
  assert.deepEqual(dueItems(doc('2026-11-26T09:00:00Z', null), now, 'UTC'), []);
});

test('time helpers and the email, which never quotes the map', () => {
  const now = new Date('2026-11-28T08:30:00Z');
  assert.equal(localDate(now, 'America/Los_Angeles'), '2026-11-28');
  assert.equal(localHour(now, 'Europe/Berlin'), 9);
  assert.equal(isTimeZone('Europe/Amsterdam'), true);
  assert.equal(isTimeZone('Mars/Olympus'), false);
  const email = nudgeEmail(
    [
      { key: 'a', kind: 'checkin' },
      { key: 'b', kind: 'test' },
    ],
    'https://x/map',
    'https://x/off',
  );
  assert.equal(email.subject, 'A check-in and a test are waiting');
  assert.match(email.text, /https:\/\/x\/off/);
  assert.doesNotMatch(email.text, /delegate|sloppy|report/i);
});
