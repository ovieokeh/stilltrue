'use client';

import { useMemo } from 'react';
import { createId } from '../id';
import type { MapAction } from '../map/reducer';
import type { MapDoc } from '../map/types';
import type { MapDispatch } from '../map/useMapDoc';
import { activeRuns, pastRuns } from './logic';
import type { Moment, NextStep, Outcome, TestPlan } from './types';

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

const now = () => new Date().toISOString();

/**
 * The test loop's operations, each one undoable map step.
 * Reads the runs in progress (several at once, one per assumption) and finished runs.
 * Every operation on a run names it by id.
 */
export function useTests(doc: MapDoc, dispatch: MapDispatch) {
  const runs = useMemo(() => activeRuns(doc), [doc]);
  const past = useMemo(() => pastRuns(doc), [doc]);

  return useMemo(() => {
    const moment = (kind: Moment['kind'], text: string, at = now()): Moment => ({
      id: createId(),
      type: 'moment',
      kind,
      at,
      text: text.trim(),
    });

    return {
      runs,
      past,

      /** Starts testing an assumption and returns the new run's id. */
      start(cardId: string, rating: number): string {
        const id = createId();
        dispatch(
          { type: 'startTest', run: { id, cardId, startedAt: now(), startRating: rating, events: [], endedAt: null } },
          { label: 'start test' },
        );
        return id;
      },

      logMoment(runId: string, kind: Moment['kind'], text: string) {
        dispatch({ type: 'addTestEvent', runId, event: moment(kind, text) }, { label: 'log moment' });
      },

      planTest(runId: string, plan: TestPlan) {
        dispatch(
          {
            type: 'addTestEvent',
            runId,
            event: { id: createId(), type: 'test', at: now(), plan, result: null, skipped: false },
          },
          { label: 'plan test' },
        );
      },

      recordResult(runId: string, testId: string, result: ResultInput) {
        dispatch(
          { type: 'updateTest', runId, testId, patch: { result: { at: now(), ...result } } },
          { label: 'record result' },
        );
      },

      skipTest(runId: string, testId: string) {
        dispatch({ type: 'updateTest', runId, testId, patch: { skipped: true } }, { label: 'skip test' });
      },

      removeEvent(runId: string, eventId: string) {
        dispatch({ type: 'removeTestEvent', runId, eventId }, { label: 'remove entry' });
      },

      /** The weekly check-in, saved as one step. */
      checkIn(runId: string, input: CheckInInput) {
        const at = now();
        const actions: MapAction[] = [];
        if (input.moment?.text.trim()) {
          actions.push({ type: 'addTestEvent', runId, event: moment(input.moment.kind, input.moment.text, at) });
        }
        if (input.result) {
          const { testId, ...result } = input.result;
          actions.push({ type: 'updateTest', runId, testId, patch: { result: { at, ...result } } });
        }
        actions.push({
          type: 'addTestEvent',
          runId,
          event: { id: createId(), type: 'checkin', at, rating: input.rating, next: input.next },
        });
        if (input.next === 'done') actions.push({ type: 'endTest', runId, at });
        dispatch({ type: 'batch', actions }, { label: 'check in' });
      },

      stop(runId: string) {
        dispatch({ type: 'endTest', runId, at: now() }, { label: 'stop testing' });
      },
    };
  }, [dispatch, past, runs]);
}

export type TestsState = ReturnType<typeof useTests>;
