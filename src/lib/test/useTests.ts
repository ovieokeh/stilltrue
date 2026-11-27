'use client';

import { useMemo } from 'react';
import type { MapDoc } from '../map/types';
import type { MapDispatch } from '../map/useMapDoc';
import {
  checkInAction,
  logMomentAction,
  planTestAction,
  recordResultAction,
  startTestAction,
  type CheckInInput,
  type ResultInput,
} from './actions';
import { activeRuns, pastRuns } from './logic';
import type { Moment, TestPlan } from './types';

export type { CheckInInput, ResultInput } from './actions';

const now = () => new Date().toISOString();

/**
 * The test loop's operations, each one undoable map step.
 * Reads the runs in progress (several at once, one per assumption) and finished runs.
 * Every operation on a run names it by id.
 */
export function useTests(doc: MapDoc, dispatch: MapDispatch) {
  const runs = useMemo(() => activeRuns(doc), [doc]);
  const past = useMemo(() => pastRuns(doc), [doc]);

  return useMemo(
    () => ({
      runs,
      past,

      /** Starts testing an assumption and returns the new run's id. */
      start(cardId: string, rating: number): string {
        const { runId, action } = startTestAction(cardId, rating);
        dispatch(action, { label: 'start test' });
        return runId;
      },

      logMoment(runId: string, kind: Moment['kind'], text: string) {
        dispatch(logMomentAction(runId, kind, text), { label: 'log moment' });
      },

      planTest(runId: string, plan: TestPlan) {
        dispatch(planTestAction(runId, plan).action, { label: 'plan test' });
      },

      recordResult(runId: string, testId: string, result: ResultInput) {
        dispatch(recordResultAction(runId, testId, result), { label: 'record result' });
      },

      skipTest(runId: string, testId: string) {
        dispatch({ type: 'updateTest', runId, testId, patch: { skipped: true } }, { label: 'skip test' });
      },

      removeEvent(runId: string, eventId: string) {
        dispatch({ type: 'removeTestEvent', runId, eventId }, { label: 'remove entry' });
      },

      /** The weekly check-in, saved as one step. */
      checkIn(runId: string, input: CheckInInput) {
        dispatch(checkInAction(runId, input), { label: 'check in' });
      },

      stop(runId: string) {
        dispatch({ type: 'endTest', runId, at: now() }, { label: 'stop testing' });
      },
    }),
    [dispatch, past, runs],
  );
}

export type TestsState = ReturnType<typeof useTests>;
