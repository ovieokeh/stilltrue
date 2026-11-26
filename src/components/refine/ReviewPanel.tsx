'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { CloseIcon, RefreshIcon, SlidersIcon } from '@/components/ui/icons';
import { SheetHandle } from '@/components/ui/SheetHandle';
import { useSheetDrag } from '@/components/ui/useSheetDrag';
import { COLUMNS } from '@/lib/map/columns';
import { columnIds } from '@/lib/map/geometry';
import type { MapDoc } from '@/lib/map/types';
import { modelLabel } from '@/lib/refine/catalog';
import type { RefineState } from '@/lib/refine/useRefine';
import type { Review } from '@/lib/refine/types';
import { hasChange, ReviewItem } from './ReviewItem';
import styles from './ReviewPanel.module.css';

type Tab = 'open' | 'applied' | 'dismissed';

interface ReviewPanelProps {
  doc: MapDoc;
  refine: RefineState;
  /** Scroll to and highlight this card's suggestions. */
  focusCardId: string | null;
  /** The suggestion whose change is drawn on the map. */
  previewId: string | null;
  /** Null when the map can't show previews (phone). */
  onPreview: ((reviewId: string | null) => void) | null;
  onApply: (review: Review) => void;
  onShowCard: (id: string) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

const NEEDS_SETTINGS = new Set(['no_credentials', 'auth', 'forbidden']);

/**
 * Side panel with Refine's suggestions in Open / Applied / Dismissed tabs.
 * On phones it's a bottom sheet you can drag between full, half and peek.
 * Showing a card from it drops the sheet to peek, so the card is visible.
 */
export function ReviewPanel({
  doc,
  refine,
  focusCardId,
  previewId,
  onPreview,
  onApply,
  onShowCard,
  onOpenSettings,
  onClose,
}: ReviewPanelProps) {
  const { result, open, applied, dismissed, status, error } = refine;
  const [tab, setTab] = useState<Tab>('open');
  const body = useRef<HTMLDivElement>(null);
  const running = status === 'running';
  const sheet = useSheetDrag<HTMLElement>({ detents: ['full', 'half', 'peek'], initial: 'half', onDismiss: onClose });
  const showCard = (id: string) => {
    sheet.setDetent('peek');
    onShowCard(id);
  };

  const cardsById = useMemo(() => new Map(doc.cards.map((card) => [card.id, card])), [doc.cards]);

  // Open suggestions: whole map first, then by lane and card order.
  const openGroups = useMemo(() => {
    const order = new Map(COLUMNS.flatMap((_, col) => columnIds(doc.cards, col)).map((id, i) => [id, i]));
    const general = open.filter((r) => !r.cardId);
    const byLane = COLUMNS.map((column, col) => ({
      label: column.label,
      items: open
        .filter((r) => r.cardId && cardsById.get(r.cardId)?.col === col)
        .sort((a, b) => (order.get(a.cardId!) ?? 0) - (order.get(b.cardId!) ?? 0)),
    }));
    return [{ label: 'Whole map', items: general }, ...byLane].filter((group) => group.items.length > 0);
  }, [cardsById, doc.cards, open]);

  // A badge click always lands on the Open tab.
  useEffect(() => {
    if (!focusCardId) return;
    setTab('open');
    requestAnimationFrame(() =>
      body.current
        ?.querySelector(`[data-review-card="${CSS.escape(focusCardId)}"]`)
        ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
    );
  }, [focusCardId]);

  // A new review starts on Open; leaving Open stops any preview.
  useEffect(() => setTab('open'), [result?.createdAt]);
  useEffect(() => {
    if (tab !== 'open') onPreview?.(null);
  }, [onPreview, tab]);

  const item = (review: Review) => {
    const previewable = !!onPreview && review.status === 'open' && hasChange(review);
    return (
      <div
        key={review.id}
        onMouseEnter={previewable ? () => onPreview(review.id) : undefined}
        onMouseLeave={previewable ? () => onPreview(null) : undefined}
        onFocus={previewable ? () => onPreview(review.id) : undefined}
        onBlur={
          previewable
            ? (event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onPreview(null);
              }
            : undefined
        }
      >
        <ReviewItem
          review={review}
          cardsById={cardsById}
          highlighted={!!focusCardId && review.cardId === focusCardId}
          previewing={previewId === review.id}
          onShowCard={showCard}
          onApply={(r) => {
            onPreview?.(null);
            onApply(r);
          }}
          onDismiss={(id) => {
            onPreview?.(null);
            refine.dismiss(id);
          }}
          onRestore={refine.restore}
        />
      </div>
    );
  };

  const tabs: Array<{ id: Tab; label: string; count: number }> = [
    { id: 'open', label: 'Open', count: open.length },
    { id: 'applied', label: 'Applied', count: applied.length },
    { id: 'dismissed', label: 'Dismissed', count: dismissed.length },
  ];

  return (
    <aside ref={sheet.sheetRef} className={styles.panel} style={sheet.style} aria-label="Refine suggestions">
      <div className={styles.grab} {...sheet.grabProps}>
        <SheetHandle />
        <header className={styles.header}>
          <div className={styles.heading}>
            <h2 className={styles.title}>Refine</h2>
            {result ? (
              <span className={styles.meta}>
                {modelLabel(result.provider, result.model)} ·{' '}
                {new Date(result.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
              </span>
            ) : null}
          </div>
          <IconButton label="AI settings" onClick={onOpenSettings}>
            <SlidersIcon />
          </IconButton>
          <IconButton label={result ? 'Review again' : 'Review map'} disabled={running} onClick={() => void refine.run()}>
            <RefreshIcon />
          </IconButton>
          <IconButton label="Close" onClick={sheet.dismiss}>
            <CloseIcon />
          </IconButton>
        </header>
      </div>

      {result ? (
        <div className={styles.tabs} role="tablist" aria-label="Suggestions">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={styles.tab}
              onClick={() => setTab(t.id)}
            >
              {t.label}
              <span className={styles.tabCount}>{t.count}</span>
            </button>
          ))}
        </div>
      ) : null}

      <div ref={body} className={styles.body} aria-busy={running}>
        {running ? (
          <div className={styles.progress} role="status">
            <span className={styles.bar} />
            <span>Reading your map…</span>
          </div>
        ) : null}

        {status === 'error' && error ? (
          <div className={styles.error} role="alert">
            <p>{error.message}</p>
            <div className={styles.errorActions}>
              {NEEDS_SETTINGS.has(error.code) ? (
                <button type="button" className={styles.primary} onClick={onOpenSettings}>
                  Open AI settings
                </button>
              ) : null}
              <button type="button" className={styles.secondary} onClick={() => void refine.run()}>
                Try again
              </button>
            </div>
          </div>
        ) : null}

        {!result && status === 'idle' ? (
          <div className={styles.empty}>
            <p>Get a few targeted suggestions to strengthen this map. Your map is sent to the AI provider you chose.</p>
            <button type="button" className={styles.primary} onClick={() => void refine.run()}>
              Review map
            </button>
          </div>
        ) : null}

        {result && tab === 'open' ? (
          <div className={running ? styles.stale : undefined}>
            {result.summary ? <p className={styles.summary}>{result.summary}</p> : null}
            {openGroups.map((group) => (
              <section key={group.label} className={styles.group}>
                <h3 className={styles.groupLabel}>{group.label}</h3>
                {group.items.map(item)}
              </section>
            ))}
            {open.length === 0 ? (
              <p className={styles.done}>
                {result.reviews.length === 0
                  ? 'No specific suggestions came back this time. Try Review again, or another model in AI settings.'
                  : 'All suggestions handled. Review again after your next edits.'}
              </p>
            ) : null}
          </div>
        ) : null}

        {result && tab !== 'open' ? (
          <div className={styles.group}>
            {(tab === 'applied' ? applied : dismissed).map(item)}
            {(tab === 'applied' ? applied : dismissed).length === 0 ? (
              <p className={styles.done}>{tab === 'applied' ? 'Nothing applied yet.' : 'Nothing dismissed.'}</p>
            ) : null}
          </div>
        ) : null}
      </div>

    </aside>
  );
}
