'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AiSettingsDialog } from '@/components/refine/AiSettingsDialog';
import { RefineButton } from '@/components/refine/RefineButton';
import { ReviewPanel } from '@/components/refine/ReviewPanel';
import { SiteHeader } from '@/components/site/SiteHeader';
import { Sheet } from '@/components/ui/Sheet';
import { Toast } from '@/components/ui/Toast';
import { cx } from '@/lib/cx';
import { COLUMNS } from '@/lib/map/columns';
import { boardMetrics, PHONE_MAX_WIDTH, windowStartFor } from '@/lib/map/geometry';
import type { HistoryMeta } from '@/lib/map/history';
import type { MapAction } from '@/lib/map/reducer';
import { useMapDoc, type HistoryListener } from '@/lib/map/useMapDoc';
import type { Review } from '@/lib/refine/types';
import { useRefine } from '@/lib/refine/useRefine';
import { ExampleBanner } from './ExampleBanner';
import { LaneMinimap } from './LaneMinimap';
import { MapBoard, type BoardPreview } from './MapBoard';
import { MapMenu } from './MapMenu';
import { MapTitle } from './MapTitle';
import { PhoneMap } from './phone/PhoneMap';
import { UndoRedo, useUndoShortcuts } from './UndoRedo';
import { useElementWidth } from './useElementWidth';
import styles from './MapScreen.module.css';

/** Horizontal padding inside the paper sheet. The board gets the rest. */
const SHEET_PADDING_X = 32;
const SPOTLIGHT_MS = 1800;

interface ToastState {
  key: number;
  message: string;
}

/** The change a suggestion would make, in the board's terms. */
function toBoardPreview(review: Review): BoardPreview {
  const cardIds = [
    review.cardId,
    review.link?.from,
    review.link?.to,
    review.newCard?.linkFrom ?? undefined,
  ].filter((id): id is string => !!id);
  return {
    cardIds,
    link: review.link,
    newCard: review.newCard,
    rewrite: review.cardId && review.rewrite ? { cardId: review.cardId, text: review.rewrite } : null,
  };
}

/**
 * Picks the layout from the space available:
 * - phone: one lane at a time
 * - otherwise: a board showing as many adjacent lanes as fit (all five when wide)
 * Also hosts Refine (button, suggestions panel, previews, AI settings) and undo/redo.
 */
export function MapScreen() {
  const historyListener = useRef<HistoryListener | null>(null);
  const { doc, dispatch, ready, isExample, importDoc, undo, redo, undoLabel, redoLabel } = useMapDoc({
    onHistory: (kind, meta) => historyListener.current?.(kind, meta),
  });
  const refine = useRefine(doc, dispatch, { ready, persist: !isExample });
  const [areaRef, areaWidth] = useElementWidth<HTMLDivElement>();
  const [windowStart, setWindowStart] = useState(0);
  const [panelOpen, setPanelOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [panelFocus, setPanelFocus] = useState<string | null>(null);
  const [spotlight, setSpotlight] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    historyListener.current = refine.onHistory;
  }, [refine.onHistory]);

  useUndoShortcuts(undo, redo);

  const isPhone = areaWidth > 0 && areaWidth < PHONE_MAX_WIDTH;
  const metrics = useMemo(
    () => (areaWidth > 0 && !isPhone ? boardMetrics(areaWidth - 2 * SHEET_PADDING_X, windowStart) : null),
    [areaWidth, isPhone, windowStart],
  );

  const showToast = useCallback((message: string) => setToast({ key: Date.now(), message }), []);
  const hideToast = useCallback(() => setToast(null), []);

  // Board and phone edits go through here so deleting a card offers Undo.
  const editMap = useCallback(
    (action: MapAction, meta?: HistoryMeta) => {
      dispatch(action, meta);
      if (action.type === 'removeCard') showToast('Card deleted');
    },
    [dispatch, showToast],
  );

  const showLane = useCallback(
    (col: number) => {
      if (metrics) setWindowStart(windowStartFor(metrics, col));
    },
    [metrics],
  );

  /** Slides the window as little as possible so every given lane is visible (if they fit). */
  const showLanes = useCallback(
    (cols: number[]) => {
      if (!metrics || cols.length === 0) return;
      const lo = Math.min(...cols);
      const hi = Math.max(...cols);
      const start = Math.min(Math.max(metrics.start, hi - metrics.count + 1), lo);
      setWindowStart(Math.max(0, Math.min(start, COLUMNS.length - metrics.count)));
    },
    [metrics],
  );

  const showCard = useCallback(
    (id: string) => {
      const card = doc.cards.find((c) => c.id === id);
      if (!card) return;
      showLane(card.col);
      setSpotlight(null);
      requestAnimationFrame(() => setSpotlight(id));
    },
    [doc.cards, showLane],
  );

  useEffect(() => {
    if (!spotlight) return;
    const timer = window.setTimeout(() => setSpotlight(null), SPOTLIGHT_MS);
    return () => window.clearTimeout(timer);
  }, [spotlight]);

  // Preview: the hovered/focused open suggestion, drawn on the board.
  const previewReview = useMemo(
    () => (previewId ? (refine.open.find((r) => r.id === previewId) ?? null) : null),
    [previewId, refine.open],
  );
  const boardPreview = useMemo(() => (previewReview ? toBoardPreview(previewReview) : null), [previewReview]);

  useEffect(() => {
    if (!previewReview) return;
    const colOf = (id: string) => doc.cards.find((c) => c.id === id)?.col;
    const cols = [
      ...toBoardPreview(previewReview).cardIds.map(colOf),
      previewReview.newCard?.col,
    ].filter((col): col is number => col !== undefined);
    showLanes(cols);
    // Only when the previewed suggestion changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewReview?.id]);

  const reviewCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const review of refine.open) {
      if (review.cardId) counts.set(review.cardId, (counts.get(review.cardId) ?? 0) + 1);
    }
    return counts;
  }, [refine.open]);

  const openRefine = () => {
    setPanelFocus(null);
    setPanelOpen(true);
    if (!refine.result && refine.status !== 'running') void refine.run();
  };

  const openReviewsFor = useCallback((cardId: string) => {
    setPanelFocus(cardId);
    setPanelOpen(true);
  }, []);

  const applyReview = useCallback(
    (review: Review) => {
      showToast(refine.apply(review));
    },
    [refine, showToast],
  );

  const history = { undoLabel, redoLabel, onUndo: undo, onRedo: redo };
  const minimap =
    metrics && metrics.count < COLUMNS.length ? (
      <LaneMinimap start={metrics.start} count={metrics.count} onShow={showLane} />
    ) : null;

  return (
    <div className={cx(styles.screen, panelOpen && styles.withPanel)}>
      <SiteHeader
        actions={
          <>
            {ready && !isPhone ? <UndoRedo {...history} /> : null}
            {ready ? (
              <RefineButton
                running={refine.status === 'running'}
                count={refine.open.length}
                expanded={panelOpen}
                onClick={() => (panelOpen ? setPanelOpen(false) : openRefine())}
              />
            ) : null}
            {ready ? (
              <MapMenu
                doc={doc}
                onImport={importDoc}
                onOpenAiSettings={() => setSettingsOpen(true)}
                history={isPhone ? history : undefined}
              />
            ) : null}
          </>
        }
      >
        <MapTitle value={doc.title} onChange={(title) => dispatch({ type: 'setTitle', title })} />
      </SiteHeader>
      {ready && isExample ? (
        <div className={styles.bannerSlot}>
          <ExampleBanner />
        </div>
      ) : null}
      <main className={styles.main}>
        <div ref={areaRef} className={styles.area}>
          {!ready || areaWidth === 0 ? (
            <div className={styles.placeholder} aria-busy="true" />
          ) : isPhone ? (
            <PhoneMap
              doc={doc}
              dispatch={editMap}
              reviewCounts={reviewCounts}
              spotlight={spotlight}
              onOpenReviews={openReviewsFor}
            />
          ) : metrics ? (
            <Sheet className={styles.sheet} style={{ paddingInline: SHEET_PADDING_X }}>
              <MapBoard
                doc={doc}
                dispatch={editMap}
                preview={boardPreview}
                metrics={metrics}
                onShowLane={showLane}
                reviewCounts={reviewCounts}
                spotlight={spotlight}
                onOpenReviews={openReviewsFor}
              />
            </Sheet>
          ) : null}
          {minimap}
        </div>
      </main>

      {panelOpen ? (
        <ReviewPanel
          doc={doc}
          refine={refine}
          focusCardId={panelFocus}
          previewId={previewId}
          onPreview={isPhone ? null : setPreviewId}
          onApply={applyReview}
          onShowCard={showCard}
          onOpenSettings={() => setSettingsOpen(true)}
          onClose={() => {
            setPreviewId(null);
            setPanelOpen(false);
          }}
        />
      ) : null}
      {settingsOpen ? <AiSettingsDialog onClose={() => setSettingsOpen(false)} /> : null}
      {toast ? (
        <Toast key={toast.key} message={toast.message} actionLabel="Undo" onAction={undo} onDone={hideToast} />
      ) : null}
    </div>
  );
}
