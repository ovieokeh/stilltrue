/**
 * Testing a big assumption, after Kegan & Lahey: notice it, run small safe tests,
 * record what happens, and rate how true it feels. Several assumptions can be tested at once,
 * but each has at most one run in progress.
 * Stored in the map document, so export/import and undo include it.
 */

/** "It showed up" or a counterexample, logged while noticing. */
export interface Moment {
  id: string;
  type: 'moment';
  kind: 'noticed' | 'counter';
  at: string;
  text: string;
}

export interface TestPlan {
  /** What I'll do. */
  action: string;
  /** When I plan to do it (ISO date-time), or null. */
  when: string | null;
  /** An event to anchor it to, e.g. "after the planning meeting". */
  cue: string;
  /** What I'd expect if the assumption were true. */
  expect: string;
}

/** How the result compared with the prediction. */
export type Outcome = 'better' | 'expected' | 'mixed';

export interface TestResult {
  at: string;
  happened: string;
  learned: string;
  /** Null when not answered. */
  outcome: Outcome | null;
  /** How true the assumption feels afterwards, 0–100. */
  rating: number;
}

export interface TestEntry {
  id: string;
  type: 'test';
  at: string;
  plan: TestPlan;
  result: TestResult | null;
  /** Marked as not run. */
  skipped: boolean;
}

export type NextStep = 'bigger' | 'notice' | 'done';

export interface CheckIn {
  id: string;
  type: 'checkin';
  at: string;
  rating: number;
  next: NextStep;
}

export type TestEvent = Moment | TestEntry | CheckIn;

export interface TestRun {
  id: string;
  /** The big assumption card being tested. */
  cardId: string;
  startedAt: string;
  /** How true it felt at the start, 0–100. */
  startRating: number;
  /** Oldest first. */
  events: TestEvent[];
  endedAt: string | null;
}
