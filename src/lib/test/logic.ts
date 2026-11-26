import type { MapDoc } from '../map/types';
import type { CheckIn, Moment, TestEntry, TestEvent, TestRun } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;
/** A check-in is due this long after the start or the last check-in. */
export const CHECK_IN_DAYS = 7;

export const isMoment = (event: TestEvent): event is Moment => event.type === 'moment';
export const isTest = (event: TestEvent): event is TestEntry => event.type === 'test';
export const isCheckIn = (event: TestEvent): event is CheckIn => event.type === 'checkin';

/** Runs in progress, oldest first. Several can run at once, one per assumption. */
export function activeRuns(doc: MapDoc): TestRun[] {
  return (doc.tests ?? []).filter((run) => !run.endedAt).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

/** The run in progress for one assumption, if any. */
export function runFor(doc: MapDoc, cardId: string): TestRun | null {
  return doc.tests?.find((run) => !run.endedAt && run.cardId === cardId) ?? null;
}

/** Finished runs, most recent first. */
export function pastRuns(doc: MapDoc): TestRun[] {
  return (doc.tests ?? []).filter((run) => run.endedAt).sort((a, b) => b.endedAt!.localeCompare(a.endedAt!));
}

export interface Rating {
  at: string;
  value: number;
}

/**
 * Every rating in time order: the start, each test result, each check-in.
 * A check-in that records a result saves both at the same moment; they count once.
 */
export function ratings(run: TestRun): Rating[] {
  const list: Rating[] = [{ at: run.startedAt, value: run.startRating }];
  for (const event of run.events) {
    if (isTest(event) && event.result) list.push({ at: event.result.at, value: event.result.rating });
    if (isCheckIn(event)) list.push({ at: event.at, value: event.rating });
  }
  list.sort((a, b) => a.at.localeCompare(b.at));
  return list.filter((rating, i) => rating.at !== list[i + 1]?.at);
}

export const currentRating = (run: TestRun) => ratings(run).at(-1)!.value;

/** Tests planned but not yet recorded or skipped, oldest first. */
export const openTests = (run: TestRun) => run.events.filter(isTest).filter((t) => !t.result && !t.skipped);

/** When the next check-in is due. */
export function nextCheckIn(run: TestRun): Date {
  const last = run.events.filter(isCheckIn).at(-1)?.at ?? run.startedAt;
  return new Date(new Date(last).getTime() + CHECK_IN_DAYS * DAY_MS);
}

export const isCheckInDue = (run: TestRun, now = new Date()) => now >= nextCheckIn(run);

/** Moments logged since the last check-in (or the start). */
export function momentsSinceCheckIn(run: TestRun): Moment[] {
  const last = run.events.filter(isCheckIn).at(-1)?.at ?? '';
  return run.events.filter(isMoment).filter((m) => m.at > last);
}

/** 1 in the first seven days, 2 in the next seven, and so on. */
export function weekNumber(run: TestRun, now = new Date()): number {
  return Math.max(1, Math.floor((now.getTime() - new Date(run.startedAt).getTime()) / (CHECK_IN_DAYS * DAY_MS)) + 1);
}

export interface Evidence {
  /** Moments when the assumption showed up, and tests that went as predicted. */
  forIt: { showedUp: number; asPredicted: number };
  /** Counterexamples, and tests that went better than predicted. */
  against: { counter: number; better: number };
  /** Tests with a mixed result. */
  mixed: number;
}

/** What's been logged, optionally only after a time (e.g. the last rating). */
export function evidence(run: TestRun, after = ''): Evidence {
  const e: Evidence = { forIt: { showedUp: 0, asPredicted: 0 }, against: { counter: 0, better: 0 }, mixed: 0 };
  for (const event of run.events) {
    if (isMoment(event) && event.at > after) {
      if (event.kind === 'counter') e.against.counter++;
      else e.forIt.showedUp++;
    }
    if (isTest(event) && event.result && event.result.at > after) {
      if (event.result.outcome === 'better') e.against.better++;
      else if (event.result.outcome === 'expected') e.forIt.asPredicted++;
      else if (event.result.outcome === 'mixed') e.mixed++;
    }
  }
  return e;
}

export const lastRatingAt = (run: TestRun) => ratings(run).at(-1)!.at;

/**
 * The evidence leans against the assumption, but the rating hasn't moved over the last two ratings.
 * A gap like this is normal; the panel says so gently. The rating itself is never changed.
 */
export function feelsStuck(run: TestRun): boolean {
  const all = ratings(run);
  if (all.length < 2 || all.at(-1)!.value !== all.at(-2)!.value) return false;
  const e = evidence(run);
  const against = e.against.counter + e.against.better;
  return against >= 2 && against > e.forIt.showedUp + e.forIt.asPredicted;
}

export interface RunSummary {
  from: number;
  to: number;
  weeks: number;
  tests: number;
  moments: number;
}

export function summarize(run: TestRun, now = new Date()): RunSummary {
  const end = run.endedAt ? new Date(run.endedAt) : now;
  const all = ratings(run);
  return {
    from: all[0].value,
    to: all.at(-1)!.value,
    weeks: Math.max(1, Math.round((end.getTime() - new Date(run.startedAt).getTime()) / (CHECK_IN_DAYS * DAY_MS))),
    tests: run.events.filter(isTest).filter((t) => t.result).length,
    moments: run.events.filter(isMoment).length,
  };
}

const pad = (n: number) => String(n).padStart(2, '0');
/** Local date-time in iCalendar's floating form, e.g. 20261130T090000. */
const icsLocal = (d: Date) =>
  `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const icsUtc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsText = (text: string) => text.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');

/**
 * A weekly calendar event for the check-in, starting on the next due day at 9:00 local time,
 * with an alert at the start time.
 * Lines end in CRLF, as the format requires.
 */
export function checkInCalendar(run: TestRun, assumption: string, url: string, now = new Date()): string {
  const start = nextCheckIn(run);
  start.setHours(9, 0, 0, 0);
  const end = new Date(start.getTime() + 15 * 60 * 1000);
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//StillTrue//Check-in//EN',
    'BEGIN:VEVENT',
    `UID:${run.id}@immunity-map`,
    `DTSTAMP:${icsUtc(now)}`,
    `DTSTART:${icsLocal(start)}`,
    `DTEND:${icsLocal(end)}`,
    'RRULE:FREQ=WEEKLY',
    'SUMMARY:StillTrue check-in',
    `DESCRIPTION:${icsText(`Testing: ${assumption}\nOpen ${url}`)}`,
    `URL:${url}`,
    // Notify at the start time. Without an alarm, many calendar apps show the event silently.
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:StillTrue check-in',
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}
