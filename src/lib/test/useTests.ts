'use client';

import { useMemo } from 'react';
import { createId } from '../id';
import type { MapAction } from '../map/reducer';
import type { MapDoc } from '../map/types';
import type { MapDispatch } from '../map/useMapDoc';
import { activeRun, pastRuns } from './logic';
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
 * Reads the active run (one at a time) and finished runs from the map.
 */
export function useTests(doc: MapDoc, dispatch: MapDispatch) {
  const run = activeRun(doc);
  const past = useMemo(() => pastRuns(doc), [doc]);

  return useMemo(() => {
    const onRun = (fn: (runId: string) => void) => () => run && fn(run.id);
    const moment = (kind: Moment['kind'], text: string, at = now()): Moment => ({
      id: createId(),
      type: 'moment',
      kind,
      at,
      text: text.trim(),
    });

    return {
      run,
      past,

      start(cardId: string, rating: number) {
        dispatch(
          {
            type: 'startTest',
            run: { id: createId(), cardId, startedAt: now(), startRating: rating, events: [], endedAt: null },
          },
          { label: 'start test' },
        );
      },

      logMoment(kind: Moment['kind'], text: string) {
        onRun((runId) =>
          dispatch({ type: 'addTestEvent', runId, event: moment(kind, text) }, { label: 'log moment' }),
        )();
      },

      planTest(plan: TestPlan) {
        onRun((runId) =>
          dispatch(
            {
              type: 'addTestEvent',
              runId,
              event: { id: createId(), type: 'test', at: now(), plan, result: null, skipped: false },
            },
            { label: 'plan test' },
          ),
        )();
      },

      recordResult(testId: string, result: ResultInput) {
        onRun((runId) =>
          dispatch(
            { type: 'updateTest', runId, testId, patch: { result: { at: now(), ...result } } },
            { label: 'record result' },
          ),
        )();
      },

      skipTest(testId: string) {
        onRun((runId) =>
          dispatch({ type: 'updateTest', runId, testId, patch: { skipped: true } }, { label: 'skip test' }),
        )();
      },

      removeEvent(eventId: string) {
        onRun((runId) => dispatch({ type: 'removeTestEvent', runId, eventId }, { label: 'remove entry' }))();
      },

      /** The weekly check-in, saved as one step. */
      checkIn(input: CheckInInput) {
        onRun((runId) => {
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
        })();
      },

      stop() {
        onRun((runId) => dispatch({ type: 'endTest', runId, at: now() }, { label: 'stop testing' }))();
      },
    };
  }, [dispatch, past, run]);
}

export type TestsState = ReturnType<typeof useTests>;
