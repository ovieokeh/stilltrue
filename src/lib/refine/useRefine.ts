'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createId } from '../id';
import { COLUMNS } from '../map/columns';
import type { HistoryListener, MapDispatch } from '../map/useMapDoc';
import type { MapAction } from '../map/reducer';
import type { MapDoc } from '../map/types';
import { useWorkspace } from '../workspace/context';
import { readWorkspaceItem, writeWorkspaceItem, type Workspace } from '../workspace/storage';
import { loadAiSettings } from './settings';
import { MAX_PAST_REVIEWS, type PastReview, type RefineErrorInfo, type RefineResult, type Review, type ReviewStatus } from './types';

export type RefineStatus = 'idle' | 'running' | 'error';

function loadStored(workspace: Workspace): RefineResult | null {
  try {
    const raw = readWorkspaceItem(workspace, 'review');
    if (!raw) return null;
    const result = JSON.parse(raw) as RefineResult;
    // Reviews saved before statuses existed are open.
    return { ...result, reviews: result.reviews.map((r) => ({ ...r, status: r.status ?? 'open' })) };
  } catch {
    return null;
  }
}

/** An open suggestion still makes sense if everything it points at exists and isn't already done. */
function reviewMatchesDoc(review: Review, doc: MapDoc): boolean {
  const has = (id: string) => doc.cards.some((card) => card.id === id);
  if (review.cardId && !has(review.cardId)) return false;
  if (review.link) {
    const { from, to } = review.link;
    if (!has(from) || !has(to)) return false;
    if (doc.links.some((l) => l.from === from && l.to === to)) return false;
  }
  return true;
}

const isResolved = (review: Review) => review.status !== 'open';
const byRecent = (a: Review, b: Review) => (b.resolvedAt ?? '').localeCompare(a.resolvedAt ?? '');

/** Most recently applied or dismissed suggestions, kept across runs. */
function resolvedOf(result: RefineResult | null): Review[] {
  return (result?.reviews ?? []).filter(isResolved).sort(byRecent).slice(0, MAX_PAST_REVIEWS);
}

/** What the next review should know about, so it doesn't repeat itself. */
function pastOf(result: RefineResult | null): PastReview[] {
  return resolvedOf(result).map(({ kind, status, cardId, issue, rewrite, link, newCard }) => ({
    kind,
    status: status as PastReview['status'],
    cardId,
    issue,
    rewrite,
    link,
    newCard,
  }));
}

/** Short message for the toast after applying. */
function appliedMessage(review: Review): string {
  const parts = [review.rewrite, review.link, review.newCard].filter(Boolean).length;
  if (parts > 1) return 'Suggestion applied';
  if (review.rewrite) return 'Rewrite applied';
  if (review.link) return 'Connection added';
  if (review.newCard) return `Card added to ${COLUMNS[review.newCard.col].label}`;
  return 'Suggestion applied';
}

interface Options {
  ready: boolean;
  /** False on the example map, so its reviews never replace yours. */
  persist: boolean;
}

/**
 * Runs Refine through the local /api/refine route and keeps the resulting suggestions.
 * Each suggestion is open, applied, or dismissed. Applying is one undoable map step;
 * undoing it reopens the suggestion (see `onHistory`).
 */
export function useRefine(doc: MapDoc, dispatch: MapDispatch, { ready, persist }: Options) {
  const { workspace, request: workspaceRequest, isCurrent } = useWorkspace();
  const [result, setResult] = useState<RefineResult | null>(null);
  const [status, setStatus] = useState<RefineStatus>('idle');
  const [error, setError] = useState<RefineErrorInfo | null>(null);
  const [loaded, setLoaded] = useState(false);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!ready || !persist) return;
    setResult(loadStored(workspace));
    setLoaded(true);
  }, [ready, persist, workspace]);

  // Save only after loading, so the initial empty state never overwrites saved suggestions.
  useEffect(() => {
    if (loaded && persist && isCurrent()) writeWorkspaceItem(workspace, 'review', result ? JSON.stringify(result) : null);
  }, [isCurrent, loaded, persist, result, workspace]);

  useEffect(() => () => request.current?.abort(), []);

  const all = useMemo(() => result?.reviews ?? [], [result]);
  const open = useMemo(() => all.filter((r) => r.status === 'open' && reviewMatchesDoc(r, doc)), [all, doc]);
  const applied = useMemo(() => all.filter((r) => r.status === 'applied').sort(byRecent), [all]);
  const dismissed = useMemo(() => all.filter((r) => r.status === 'dismissed').sort(byRecent), [all]);

  const setReviewStatus = useCallback((id: string, next: ReviewStatus) => {
    setResult(
      (current) =>
        current && {
          ...current,
          reviews: current.reviews.map((r) =>
            r.id === id ? { ...r, status: next, resolvedAt: next === 'open' ? undefined : new Date().toISOString() } : r,
          ),
        },
    );
  }, []);

  const run = useCallback(async () => {
    if (!isCurrent()) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setStatus('running');
    setError(null);

    const settings = loadAiSettings(workspace);
    try {
      const response = await workspaceRequest('/api/refine', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          provider: settings.provider,
          model: settings.model,
          apiKey: settings.apiKey || undefined,
          doc,
          past: pastOf(result),
        }),
        signal: controller.signal,
      });
      const body: unknown = await response.json().catch(() => null);
      if (controller.signal.aborted || request.current !== controller || !isCurrent()) return;
      if (!response.ok) {
        const info = (body as { error?: RefineErrorInfo } | null)?.error;
        setError(info ?? { code: 'provider', message: 'Refine failed.' });
        setStatus('error');
        return;
      }
      // New open suggestions replace old ones; applied and dismissed ones stay in their tabs.
      const next = body as RefineResult;
      setResult((current) => ({ ...next, reviews: [...next.reviews, ...resolvedOf(current)] }));
      setStatus('idle');
    } catch {
      if (controller.signal.aborted || request.current !== controller || !isCurrent()) return;
      setError({ code: 'network', message: 'Couldn’t reach the app’s server. Is it still running?' });
      setStatus('error');
    }
  }, [doc, isCurrent, result, workspace, workspaceRequest]);

  const cancel = useCallback(() => {
    request.current?.abort();
    setStatus('idle');
  }, []);

  /** Applies a suggestion as one undoable step. Returns a message for the toast. */
  const apply = useCallback(
    (review: Review): string => {
      const actions: MapAction[] = [];
      if (review.cardId && review.rewrite) actions.push({ type: 'setText', id: review.cardId, text: review.rewrite });
      if (review.link) actions.push({ type: 'addLink', id: createId(), ...review.link });
      if (review.newCard) {
        const { col, text, linkFrom } = review.newCard;
        actions.push({
          type: 'addCard',
          id: createId(),
          col,
          text,
          link: linkFrom ? { id: createId(), from: linkFrom } : undefined,
        });
      }
      if (actions.length) dispatch({ type: 'batch', actions }, { label: 'apply suggestion', reviewId: review.id });
      setReviewStatus(review.id, 'applied');
      return appliedMessage(review);
    },
    [dispatch, setReviewStatus],
  );

  const dismiss = useCallback((id: string) => setReviewStatus(id, 'dismissed'), [setReviewStatus]);
  const restore = useCallback((id: string) => setReviewStatus(id, 'open'), [setReviewStatus]);

  /** Keeps suggestion status in step with the map's undo/redo. */
  const onHistory: HistoryListener = useCallback(
    (kind, meta) => {
      if (meta.reviewId) setReviewStatus(meta.reviewId, kind === 'undo' ? 'open' : 'applied');
    },
    [setReviewStatus],
  );

  return { result, open, applied, dismissed, status, error, run, cancel, apply, dismiss, restore, onHistory };
}

export type RefineState = ReturnType<typeof useRefine>;
