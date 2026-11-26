import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mapReducer } from '../map/reducer';
import { parseMapFile, serializeMap } from '../map/storage';
import type { MapDoc } from '../map/types';
import {
  activeRuns,
  checkInCalendar,
  currentRating,
  evidence,
  feelsStuck,
  isCheckInDue,
  lastRatingAt,
  momentsSinceCheckIn,
  nextCheckIn,
  openTests,
  ratings,
  summarize,
  weekNumber,
} from './logic';
import type { TestRun } from './types';
import { cleanRuns } from './validate';

const run: TestRun = {
  id: 'r1',
  cardId: 'a1',
  startedAt: '2026-11-03T09:00:00.000Z',
  startRating: 80,
  endedAt: null,
  events: [
    { id: 'm1', type: 'moment', kind: 'noticed', at: '2026-11-06T22:00:00.000Z', text: 'Rewrote a summary.' },
    {
      id: 't1',
      type: 'test',
      at: '2026-11-08T10:00:00.000Z',
      plan: { action: 'Skip stand-up.', when: null, cue: '', expect: 'Chaos.' },
      result: { at: '2026-11-18T12:00:00.000Z', happened: 'Fine.', learned: 'Not needed there.', outcome: 'better', rating: 55 },
      skipped: false,
    },
    { id: 'c1', type: 'checkin', at: '2026-11-10T09:00:00.000Z', rating: 70, next: 'bigger' },
    { id: 'm2', type: 'moment', kind: 'counter', at: '2026-11-12T09:00:00.000Z', text: 'Asked for my view.' },
    {
      id: 't2',
      type: 'test',
      at: '2026-11-20T10:00:00.000Z',
      plan: { action: 'Hand off the report.', when: '2026-11-30T10:00:00.000Z', cue: '', expect: '' },
      result: null,
      skipped: false,
    },
  ],
};

const doc: MapDoc = {
  version: 1,
  title: 'T',
  cards: [{ id: 'a1', col: 4, ord: 0, text: 'If others can do my job, I have no value.' }],
  links: [],
  tests: [run],
};

describe('test logic', () => {
  it('orders ratings by time, from the start through results and check-ins', () => {
    assert.deepEqual(ratings(run).map((r) => r.value), [80, 70, 55]);
    assert.equal(currentRating(run), 55);
  });

  it('lists open tests only', () => {
    assert.deepEqual(openTests(run).map((t) => t.id), ['t2']);
  });

  it('schedules the check-in a week after the last one', () => {
    assert.equal(nextCheckIn(run).toISOString(), '2026-11-17T09:00:00.000Z');
    assert.equal(isCheckInDue(run, new Date('2026-11-16T00:00:00Z')), false);
    assert.equal(isCheckInDue(run, new Date('2026-11-17T09:00:00Z')), true);
  });

  it('collects moments since the last check-in', () => {
    assert.deepEqual(momentsSinceCheckIn(run).map((m) => m.id), ['m2']);
  });

  it('counts weeks from the start', () => {
    assert.equal(weekNumber(run, new Date('2026-11-03T10:00:00Z')), 1);
    assert.equal(weekNumber(run, new Date('2026-11-24T10:00:00Z')), 4);
  });

  it('summarizes a run', () => {
    assert.deepEqual(summarize(run, new Date('2026-11-24T09:00:00Z')), { from: 80, to: 55, weeks: 3, tests: 1, moments: 2 });
  });

  it('sorts evidence for and against, optionally since a time', () => {
    assert.deepEqual(evidence(run), { forIt: { showedUp: 1, asPredicted: 0 }, against: { counter: 1, better: 1 }, mixed: 0 });
    assert.deepEqual(evidence(run, '2026-11-10T09:00:00.000Z').forIt.showedUp, 0);
    assert.equal(lastRatingAt(run), '2026-11-18T12:00:00.000Z');
  });

  it('flags a rating that hasn’t moved while evidence leans against it', () => {
    assert.equal(feelsStuck(run), false);
    const stuck: TestRun = {
      ...run,
      events: [...run.events, { id: 'c2', type: 'checkin', at: '2026-11-20T09:00:00.000Z', rating: 55, next: 'notice' }],
    };
    assert.equal(feelsStuck(stuck), true);
  });

  it('counts a check-in that records a result as one rating', () => {
    const at = '2026-11-25T09:00:00.000Z';
    const [t2] = openTests(run);
    const checked: TestRun = {
      ...run,
      events: [
        ...run.events.filter((e) => e.id !== t2.id),
        { ...t2, result: { at, happened: 'Fine.', learned: '', outcome: 'better', rating: 30 } },
        { id: 'c2', type: 'checkin', at, rating: 30, next: 'notice' },
      ],
    };
    assert.deepEqual(ratings(checked).map((r) => r.value), [80, 70, 55, 30]);
    assert.equal(feelsStuck(checked), false);
  });

  it('writes a weekly calendar event with escaped text and CRLF lines', () => {
    const ics = checkInCalendar(run, 'If others can do my job, I have no value.', 'http://127.0.0.1:3000/map', new Date('2026-11-24T00:00:00Z'));
    assert.match(ics, /\r\nRRULE:FREQ=WEEKLY\r\n/);
    assert.match(ics, /DTSTART:20261117T090000\r\n/);
    assert.match(ics, /DESCRIPTION:Testing: If others can do my job\\, I have no value\.\\nOpen http/);
    assert.match(ics, /\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:StillTrue check-in\r\nTRIGGER:PT0M\r\nEND:VALARM\r\nEND:VEVENT\r\n/);
    assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  });
});

describe('test actions', () => {
  it('starting a run on another assumption keeps the first one going', () => {
    const next = mapReducer(doc, {
      type: 'startTest',
      run: { ...run, id: 'r2', cardId: 'a2', startedAt: '2026-11-25T09:00:00.000Z', events: [] },
    });
    assert.deepEqual(
      activeRuns(next).map((r) => r.id),
      ['r1', 'r2'],
    );
  });

  it('does not start a second run on an assumption already under test', () => {
    const next = mapReducer(doc, { type: 'startTest', run: { ...run, id: 'r2', events: [] } });
    assert.equal(next, doc);
  });

  it('records a result on a test', () => {
    const result = { at: '2026-11-30T12:00:00.000Z', happened: 'Sam delivered.', learned: 'Asking beats doing.', outcome: null, rating: 40 };
    const next = mapReducer(doc, { type: 'updateTest', runId: 'r1', testId: 't2', patch: { result } });
    assert.equal(currentRating(activeRuns(next)[0]), 40);
    assert.equal(openTests(activeRuns(next)[0]).length, 0);
  });

  it('ignores actions for an unknown run', () => {
    assert.equal(mapReducer(doc, { type: 'endTest', runId: 'nope', at: 'x' }), doc);
  });
});

describe('saving tests', () => {
  it('survives export and import', () => {
    const back = parseMapFile(serializeMap(doc));
    assert.deepEqual(back?.tests, [run]);
  });

  it('drops unreadable events and ends orphaned or duplicate active runs', () => {
    const cleaned = cleanRuns(
      [
        { ...run, events: [...run.events, { id: 'x', type: 'moment', at: 'y' }] },
        { ...run, id: 'r0', startedAt: '2026-10-01T00:00:00.000Z' },
        { ...run, id: 'other', cardId: 'a2', startedAt: '2026-10-02T00:00:00.000Z' },
        { ...run, id: 'gone', cardId: 'missing', startedAt: '2026-11-20T00:00:00.000Z' },
        { id: 'bad' },
      ],
      new Set(['a1', 'a2']),
    );
    assert.equal(cleaned.length, 4);
    assert.equal(cleaned[0].events.length, run.events.length);
    // One active run per assumption: the older run on a1 ends; the run on a2 keeps going.
    assert.deepEqual(
      cleaned.filter((r) => !r.endedAt).map((r) => r.id),
      ['r1', 'other'],
    );
    // Ended at its last logged activity, not at its start.
    assert.equal(cleaned.find((r) => r.id === 'gone')?.endedAt, '2026-11-20T10:00:00.000Z');
    // An empty end date counts as missing.
    assert.equal(cleanRuns([{ ...run, cardId: 'missing', endedAt: '' }], new Set())[0].endedAt, '2026-11-20T10:00:00.000Z');
  });

  it('loads maps saved before tests existed', () => {
    const old = { version: 1, title: 'Old', cards: [], links: [] };
    assert.equal(parseMapFile(JSON.stringify(old))?.tests, undefined);
  });
});
