'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { MapDoc } from '../map/types';
import { loadAiSettings } from '../refine/settings';
import type { RefineErrorInfo } from '../refine/types';
import type { AssistInput, AssistOutput, AssistTask } from './assist';
import { useWorkspace } from '../workspace/context';

export type AssistState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; value: T }
  /** `noKey` means there are no credentials: show the plain fallback instead of an error. */
  | { status: 'error'; noKey: boolean; message: string };

/**
 * One kind of AI help (ideas, a drafted prediction, a check, a question) for one assumption.
 * Each `run` replaces the last; an older answer arriving late is ignored.
 */
export function useAssist<K extends AssistTask>(task: K, doc: MapDoc, cardId: string) {
  const { workspace, request: workspaceRequest, isCurrent } = useWorkspace();
  const [state, setState] = useState<AssistState<AssistOutput[K]>>({ status: 'idle' });
  const request = useRef<AbortController | null>(null);
  const docRef = useRef(doc);

  useEffect(() => {
    docRef.current = doc;
  }, [doc]);
  useEffect(() => () => request.current?.abort(), []);

  const run = useCallback(
    async (input: AssistInput = {}): Promise<AssistOutput[K] | null> => {
      if (!isCurrent()) return null;
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      setState({ status: 'loading' });
      const settings = loadAiSettings(workspace);
      try {
        const response = await workspaceRequest('/api/assist', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            provider: settings.provider,
            apiKey: settings.apiKey || undefined,
            task,
            doc: docRef.current,
            cardId,
            input,
          }),
          signal: controller.signal,
        });
        const body: unknown = await response.json().catch(() => null);
        // A newer run, a reset, or unmounting replaced this request.
        if (controller.signal.aborted || request.current !== controller || !isCurrent()) return null;
        if (!response.ok || body === null) {
          const error = (body as { error?: RefineErrorInfo } | null)?.error;
          setState({
            status: 'error',
            noKey: error?.code === 'no_credentials' || error?.code === 'auth',
            message: error?.message ?? 'Help isn’t available right now.',
          });
          return null;
        }
        const value = body as AssistOutput[K];
        setState({ status: 'done', value });
        return value;
      } catch {
        if (controller.signal.aborted || request.current !== controller || !isCurrent()) return null;
        setState({ status: 'error', noKey: false, message: 'Couldn’t reach the app’s server.' });
        return null;
      }
    },
    [cardId, isCurrent, task, workspace, workspaceRequest],
  );

  const reset = useCallback(() => {
    request.current?.abort();
    setState({ status: 'idle' });
  }, []);

  return { state, run, reset };
}
