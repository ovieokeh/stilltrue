'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type PointerEvent } from 'react';
import { PlusIcon } from '@/components/ui/icons';
import { Sheet } from '@/components/ui/Sheet';
import { createId } from '@/lib/id';
import { COLUMNS, LAST_COLUMN } from '@/lib/map/columns';
import { columnIds, lineage } from '@/lib/map/geometry';
import type { MapAction } from '@/lib/map/reducer';
import type { MapCard, MapDoc } from '@/lib/map/types';
import { LaneMinimap } from '../LaneMinimap';
import { RedoButton, UndoButton, type UndoRedoProps } from '../UndoRedo';
import { useCardFocus } from '../useCardFocus';
import { ConnectSheet } from './ConnectSheet';
import { LaneStepper } from './LaneStepper';
import { PhoneCard, type PhoneCardTone } from './PhoneCard';
import { TracePill } from './TracePill';
import styles from './PhoneMap.module.css';

/** Horizontal travel (px) that counts as a swipe between lanes. */
const SWIPE_DISTANCE = 64;

interface PhoneMapProps {
  doc: MapDoc;
  dispatch: Dispatch<MapAction>;
  reviewCounts: ReadonlyMap<string, number>;
  /** A card to show and ring briefly; the view switches to its lane. */
  spotlight: string | null;
  onOpenReviews: (cardId: string) => void;
  /** The big assumption being tested, if any. */
  testingCardId: string | null;
  /** Opens the Test panel for a big assumption. */
  onTest: (cardId: string) => void;
  /** Undo and redo sit either side of the lane bars, within thumb reach. */
  history: UndoRedoProps;
}

/**
 * The map on a phone: one lane at a time.
 * Swipe or use the arrows to change lanes.
 * Chips on a card trace its chain into the neighboring lane.
 * The "+" opens a sheet for linking to cards in the next lane.
 */
export function PhoneMap({
  doc,
  dispatch,
  reviewCounts,
  spotlight,
  onOpenReviews,
  testingCardId,
  onTest,
  history,
}: PhoneMapProps) {
  const [lane, setLane] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [trace, setTrace] = useState<string | null>(null);
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const { registerTextarea, requestFocus } = useCardFocus(doc.cards);

  const byId = useMemo(() => new Map(doc.cards.map((card) => [card.id, card])), [doc.cards]);
  const ids = columnIds(doc.cards, lane);
  const traced = useMemo(() => (trace && byId.has(trace) ? lineage(doc.links, trace) : null), [byId, doc.links, trace]);

  const goTo = useCallback(
    (col: number) => {
      if (col < 0 || col > LAST_COLUMN || col === lane) return;
      setDirection(col > lane ? 1 : -1);
      setLane(col);
      setInfoOpen(false);
    },
    [lane],
  );

  const addCard = useCallback(
    (col: number, linkFrom?: string) => {
      const id = createId();
      requestFocus(id);
      dispatch({ type: 'addCard', id, col, link: linkFrom ? { id: createId(), from: linkFrom } : undefined });
      goTo(col);
    },
    [dispatch, goTo, requestFocus],
  );

  // Showing a card from elsewhere (e.g. the Refine panel) switches to its lane.
  useEffect(() => {
    if (!spotlight) return;
    const card = byId.get(spotlight);
    if (!card) return;
    goTo(card.col);
    requestAnimationFrame(() =>
      document.querySelector(`[data-card-id="${CSS.escape(spotlight)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
    );
    // Only react to a new spotlight, not to lane changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spotlight]);

  const traceTo = useCallback(
    (id: string, col: number) => {
      setTrace(id);
      goTo(col);
    },
    [goTo],
  );

  const toneFor = (id: string): PhoneCardTone => (traced ? (traced.cards.has(id) ? 'lit' : 'dim') : 'default');
  const countLinks = (id: string, side: 'from' | 'to') => doc.links.filter((link) => link[side] === id).length;

  const onPointerDown = (event: PointerEvent) => {
    swipe.current = { x: event.clientX, y: event.clientY };
  };
  const onPointerUp = (event: PointerEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) > SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy) * 1.6) {
      goTo(lane + (dx < 0 ? 1 : -1));
    }
  };

  const source = connectFrom ? byId.get(connectFrom) : undefined;
  const column = COLUMNS[lane];

  return (
    <div className={styles.phone}>
      <LaneStepper
        col={lane}
        infoOpen={infoOpen}
        onGo={goTo}
        onToggleInfo={() => setInfoOpen((open) => !open)}
        onCloseInfo={() => setInfoOpen(false)}
      />

      {trace && byId.has(trace) ? (
        <TracePill
          text={byId.get(trace)!.text || COLUMNS[byId.get(trace)!.col].placeholder}
          onClear={() => setTrace(null)}
        />
      ) : null}

      <Sheet
        className={styles.sheet}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (swipe.current = null)}
      >
        <div key={lane} className={styles.list} data-direction={direction}>
          {ids.map((id) => {
            const card = byId.get(id)!;
            return (
              <PhoneCard
                key={id}
                card={card}
                label={column.label}
                placeholder={column.placeholder}
                inCount={countLinks(id, 'to')}
                outCount={countLinks(id, 'from')}
                prevLabel={COLUMNS[lane - 1]?.label}
                nextLabel={COLUMNS[lane + 1]?.label}
                tone={toneFor(id)}
                reviewCount={reviewCounts.get(id) ?? 0}
                spotlit={spotlight === id}
                testing={testingCardId === id}
                onTest={lane === COLUMNS.length - 1 ? onTest : null}
                onOpenReviews={onOpenReviews}
                registerTextarea={registerTextarea}
                onText={(cardId, text) => dispatch({ type: 'setText', id: cardId, text })}
                onTraceBack={(cardId) => traceTo(cardId, lane - 1)}
                onTraceForward={(cardId) => traceTo(cardId, lane + 1)}
                onConnect={setConnectFrom}
                onRemove={(cardId) => {
                  if (trace === cardId) setTrace(null);
                  dispatch({ type: 'removeCard', id: cardId });
                }}
              />
            );
          })}
          <button type="button" className={styles.add} aria-label={`Add to ${column.label}`} onClick={() => addCard(lane)}>
            <PlusIcon size={14} />
          </button>
        </div>
      </Sheet>

      <div className={styles.lanes}>
        <UndoButton {...history} />
        <LaneMinimap start={lane} count={1} onShow={goTo} />
        <RedoButton {...history} />
      </div>

      {source ? (
        <ConnectSheet
          source={source}
          targetCol={source.col + 1}
          targets={columnIds(doc.cards, source.col + 1).map((id) => byId.get(id) as MapCard)}
          linked={new Set(doc.links.filter((link) => link.from === source.id).map((link) => link.to))}
          onToggle={(targetId, linked) => {
            if (linked) {
              dispatch({ type: 'addLink', id: createId(), from: source.id, to: targetId });
            } else {
              const link = doc.links.find((l) => l.from === source.id && l.to === targetId);
              if (link) dispatch({ type: 'removeLink', id: link.id });
            }
          }}
          onNew={() => {
            setConnectFrom(null);
            addCard(source.col + 1, source.id);
          }}
          onClose={() => setConnectFrom(null)}
        />
      ) : null}
    </div>
  );
}
