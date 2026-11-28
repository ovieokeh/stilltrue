import type { MapDoc } from '../map/types';
import { activeRuns, isCheckInDue, nextCheckIn, openTests } from '../test/logic';

/**
 * What an email nudge can be about. Each item has a stable key, so the same thing is only ever
 * emailed once, however often the job runs. Emails never quote cards: they say what's due, not what
 * the belief is, since email is less private than the app.
 */
export interface DueItem {
  key: string;
  kind: 'checkin' | 'test';
}

/** The person's calendar date, YYYY-MM-DD, in their time zone. */
export function localDate(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** The person's hour of the day, 0–23, in their time zone. */
export function localHour(now: Date, timeZone: string): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(now));
}

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Weekly check-ins that are due, and planned tests whose day has come and that aren't recorded yet. */
export function dueItems(doc: MapDoc, now: Date, timeZone: string): DueItem[] {
  const today = localDate(now, timeZone);
  const items: DueItem[] = [];
  for (const run of activeRuns(doc)) {
    if (isCheckInDue(run, now)) items.push({ key: `checkin:${run.id}:${nextCheckIn(run).toISOString().slice(0, 10)}`, kind: 'checkin' });
    for (const test of openTests(run)) {
      if (test.plan.when && test.plan.when.slice(0, 10) <= today) items.push({ key: `test:${test.id}`, kind: 'test' });
    }
  }
  return items;
}

/** The email for a set of newly due items. */
export function nudgeEmail(items: DueItem[], mapUrl: string, offUrl: string): { subject: string; text: string } {
  const checkIns = items.filter((item) => item.kind === 'checkin').length;
  const tests = items.filter((item) => item.kind === 'test').length;
  const lines: string[] = [];
  if (checkIns) {
    lines.push(
      checkIns === 1
        ? 'Your weekly check-in is due. Rate how true your assumption feels now, and choose what comes next.'
        : `${checkIns} weekly check-ins are due. Rate how true each assumption feels now, and choose what comes next.`,
    );
  }
  if (tests) {
    lines.push(
      tests === 1
        ? 'Today’s the day you planned a test. Once you’ve run it, write down what happened.'
        : `You have ${tests} planned tests to run or record.`,
    );
  }
  const subject = checkIns && tests ? 'A check-in and a test are waiting' : checkIns ? 'Your StillTrue check-in is due' : 'Your planned test is today';
  const text =
    `${lines.join('\n\n')}\n\n` +
    `It takes a minute. Open StillTrue (on your phone, from your home screen), or go to ${mapUrl}\n` +
    `Or ask your connected assistant to walk you through it.\n\n` +
    `—\nYou get these because you turned on reminders in StillTrue. Turn them off: ${offUrl}\n`;
  return { subject, text };
}
