import { createId } from '../id';
import type { MapAction } from '../map/reducer';
import type { Moment, NextStep, Outcome, TestPlan } from './types';

/**
 * The test loop's changes as map actions. Plain functions, so the app (useTests) and the
 * server (MCP write tools) build exactly the same events and apply them with the same reducer.
 */

export interface ResultInput {
  happened: string;
  learned: string;
  outcome: Outcome | null;
  rating: number;
}

export interface CheckInInput {
  /** Anything else noticed this week. */
  moment: { kind: Moment['kind']; text: string } | null;
  /** The open test's outcome, if it was run. */
  result: ({ testId: string } & ResultInput) | null;
  rating: number;
  next: NextStep;
}

const stamp = () => new Date().toISOString();

const moment = (kind: Moment['kind'], text: string, at: string): Moment => ({
  id: createId(),
  type: 'moment',
  kind,
  at,
  text: text.trim(),
});

export function startTestAction(cardId: string, rating: number, at = stamp()): { runId: string; action: MapAction } {
  const runId = createId();
  return {
    runId,
    action: { type: 'startTest', run: { id: runId, cardId, startedAt: at, startRating: rating, events: [], endedAt: null } },
  };
}

export const logMomentAction = (runId: string, kind: Moment['kind'], text: string, at = stamp()): MapAction => ({
  type: 'addTestEvent',
  runId,
  event: moment(kind, text, at),
});

export function planTestAction(runId: string, plan: TestPlan, at = stamp()): { testId: string; action: MapAction } {
  const testId = createId();
  return { testId, action: { type: 'addTestEvent', runId, event: { id: testId, type: 'test', at, plan, result: null, skipped: false } } };
}

export const recordResultAction = (runId: string, testId: string, result: ResultInput, at = stamp()): MapAction => ({
  type: 'updateTest',
  runId,
  testId,
  patch: { result: { at, ...result } },
});

/** The weekly check-in as one step: an optional moment and result, the rating, and ending the run when done. */
export function checkInAction(runId: string, input: CheckInInput, at = stamp()): MapAction {
  const actions: MapAction[] = [];
  if (input.moment?.text.trim()) actions.push(logMomentAction(runId, input.moment.kind, input.moment.text, at));
  if (input.result) {
    const { testId, ...result } = input.result;
    actions.push(recordResultAction(runId, testId, result, at));
  }
  actions.push({ type: 'addTestEvent', runId, event: { id: createId(), type: 'checkin', at, rating: input.rating, next: input.next } });
  if (input.next === 'done') actions.push({ type: 'endTest', runId, at });
  return { type: 'batch', actions };
}
