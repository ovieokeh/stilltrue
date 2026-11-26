'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type PointerEvent } from 'react';
import { LanesIcon, PlusIcon } from '@/components/ui/icons';
import { Sheet } from '@/components/ui/Sheet';
import { createId } from '@/lib/id';
import { LANE_WORDS, linkPhrase } from '@/lib/map/chain';
import { COLUMNS, LAST_COLUMN } from '@/lib/map/columns';
import { columnIds } from '@/lib/map/geometry';
import type { MapAction } from '@/lib/map/reducer';
import type { MapCard, MapDoc } from '@/lib/map/types';
import { LaneMinimap } from '../LaneMinimap';
import { RedoButton, UndoButton, type UndoRedoProps } from '../UndoRedo';
import { useCardFocus } from '../useCardFocus';
import { LaneStepper } from './LaneStepper';
import { LinkSheet } from './LinkSheet';
import { NewCardSheet } from './NewCardSheet';
import { PhoneCard } from './PhoneCard';
import { PhoneOverview } from './PhoneOverview';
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
  /** Big assumptions being tested now. */
  testingCardIds: ReadonlySet<string>;
  /** Opens the Test panel for a big assumption. */
  onTest: (cardId: string) => void;
  /** Undo and redo sit either side of the lane bars, within thumb reach. */
  history: UndoRedoProps;
}

/**
 * The map on a phone: one lane at a time.
 * Swipe or use the arrows to change lanes.
 * Each card says how it connects, as a sentence: tap the one below to choose its links in the
 * next lane, or the one above to see its chain on the whole map ("Your map").
 * The dashed button adds a card by asking the lane's question.
 */
export function PhoneMap({
  doc,
  dispatch,
  reviewCounts,
  spotlight,
  onOpenReviews,
  testingCardIds,
  onTest,
  history,
}: PhoneMapProps) {
  const [lane, setLane] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [linkFrom, setLinkFrom] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ col: number; ticked: string[] } | null>(null);
  const [overview, setOverview] = useState<{ pick: string | null } | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const flashTimer = useRef(0);
  const { registerTextarea } = useCardFocus(doc.cards);

  const byId = useMemo(() => new Map(doc.cards.map((card) => [card.id, card])), [doc.cards]);
  const ids = columnIds(doc.cards, lane);
  const cardsIn = (col: number) => columnIds(doc.cards, col).map((id) => byId.get(id) as MapCard);

  const goTo = useCallback(
    (col: number) => {
      if (col < 0 || col > LAST_COLUMN || col === lane) return;
      setDirection(col > lane ? 1 : -1);
      setLane(col);
      setInfoOpen(false);
    },
    [lane],
  );

  /** Scrolls a card into view and rings it briefly. */
  const flash = useCallback((id: string) => {
    setFlashId(id);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlashId(null), 1600);
    requestAnimationFrame(() =>
      document.querySelector(`[data-card-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
    );
  }, []);
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  /** Adds a card with its text and links to cards in the lane before, as one undo step. */
  const addCard = (col: number, text: string, from: string[]) => {
    const id = createId();
    dispatch({
      type: 'batch',
      actions: [
        { type: 'addCard', id, col, text },
        ...from.map((source): MapAction => ({ type: 'addLink', id: createId(), from: source, to: id })),
      ],
    });
    goTo(col);
    flash(id);
  };

  // Showing a card from elsewhere (e.g. the Refine panel) switches to its lane.
  useEffect(() => {
    if (!spotlight) return;
    const card = byId.get(spotlight);
    if (!card) return;
    setOverview(null);
    goTo(card.col);
    requestAnimationFrame(() =>
      document.querySelector(`[data-card-id="${CSS.escape(spotlight)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
    );
    // Only react to a new spotlight, not to lane changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spotlight]);

  /** The sentence below a card: choose its links, or add the first one when the next lane is empty. */
  const openForward = (id: string) => {
    const card = byId.get(id);
    if (!card || card.col >= LAST_COLUMN) return;
    if (columnIds(doc.cards, card.col + 1).length > 0) setLinkFrom(id);
    else setAdding({ col: card.col + 1, ticked: [id] });
  };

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

  const source = linkFrom ? byId.get(linkFrom) : undefined;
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
                back={linkPhrase(doc, id, 'back')}
                forward={linkPhrase(doc, id, 'forward')}
                reviewCount={reviewCounts.get(id) ?? 0}
                spotlit={spotlight === id || flashId === id}
                testing={testingCardIds.has(id)}
                onTest={lane === LAST_COLUMN ? onTest : null}
                onOpenReviews={onOpenReviews}
                registerTextarea={registerTextarea}
                onText={(cardId, text) => dispatch({ type: 'setText', id: cardId, text })}
                onBack={(cardId) => setOverview({ pick: cardId })}
                onForward={openForward}
                onRemove={(cardId) => dispatch({ type: 'removeCard', id: cardId })}
              />
            );
          })}
          <button
            type="button"
            className={styles.add}
            onClick={() => setAdding({ col: lane, ticked: [] })}
          >
            <PlusIcon size={12} />
            <span>{LANE_WORDS[lane].add}</span>
          </button>
        </div>
      </Sheet>

      <div className={styles.lanes}>
        <UndoButton {...history} />
        <div className={styles.bars}>
          <LaneMinimap start={lane} count={1} onShow={goTo} />
          <button
            type="button"
            className={styles.overviewButton}
            aria-label="Your map: see every lane"
            title="Your map"
            onClick={() => setOverview({ pick: null })}
          >
            <LanesIcon />
          </button>
        </div>
        <RedoButton {...history} />
      </div>

      {source && source.col < LAST_COLUMN ? (
        <LinkSheet
          source={source}
          targets={cardsIn(source.col + 1)}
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
            setLinkFrom(null);
            setAdding({ col: source.col + 1, ticked: [source.id] });
          }}
          onSeeChain={() => {
            setLinkFrom(null);
            setOverview({ pick: source.id });
          }}
          onClose={() => setLinkFrom(null)}
        />
      ) : null}

      {adding ? (
        <NewCardSheet
          col={adding.col}
          sources={adding.col > 0 ? cardsIn(adding.col - 1) : []}
          ticked={adding.ticked}
          onAdd={(text, from) => addCard(adding.col, text, from)}
          onClose={() => setAdding(null)}
        />
      ) : null}

      {overview ? (
        <PhoneOverview
          doc={doc}
          initialPick={overview.pick}
          onOpen={(cardId) => {
            setOverview(null);
            const card = byId.get(cardId);
            if (card) goTo(card.col);
            flash(cardId);
          }}
          onClose={() => setOverview(null)}
        />
      ) : null}
    </div>
  );
}
