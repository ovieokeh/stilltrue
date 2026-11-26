'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch } from 'react';
import { createId } from '@/lib/id';
import { LANE_WORDS } from '@/lib/map/chain';
import { COLUMNS, LAST_COLUMN } from '@/lib/map/columns';
import {
  BOARD,
  boardHeight,
  columnIds,
  computeLayout,
  connectorPath,
  hasLeftRail,
  hasRightRail,
  inPort,
  isLaneVisible,
  laneBottom,
  laneX,
  leftRailEdge,
  lineage,
  midpoint,
  outPort,
  rightRailEdge,
  type BoardMetrics,
} from '@/lib/map/geometry';
import type { MapAction } from '@/lib/map/reducer';
import type { MapDoc } from '@/lib/map/types';
import { AddCardButton, RemoveLinkButton } from './BoardControls';
import { Card } from './Card';
import { Connector, Wire, type ConnectorTone, type ConnectorVariant } from './Connector';
import { LaneBackground, LaneHeader } from './Lane';
import { LaneRail, type RailBadge } from './LaneRail';
import { useBoardInteractions } from './useBoardInteractions';
import { useCardFocus } from './useCardFocus';
import styles from './MapBoard.module.css';

/** A proposed change to draw on the board without applying it. */
export interface BoardPreview {
  /** Cards to highlight. */
  cardIds: string[];
  link: { from: string; to: string } | null;
  newCard: { col: number; text: string; linkFrom: string | null } | null;
  rewrite: { cardId: string; text: string } | null;
}

interface MapBoardProps {
  doc: MapDoc;
  dispatch: Dispatch<MapAction>;
  preview: BoardPreview | null;
  metrics: BoardMetrics;
  /** Slide the window so a lane is visible. */
  onShowLane: (col: number) => void;
  /** Open Refine suggestions per card. */
  reviewCounts: ReadonlyMap<string, number>;
  /** A card to ring briefly. */
  spotlight: string | null;
  onOpenReviews: (cardId: string) => void;
  /** Big assumptions being tested now. */
  testingCardIds: ReadonlySet<string>;
  /** Opens the Test panel for a big assumption. */
  onTest: (cardId: string) => void;
}

/**
 * The board, showing a window of adjacent lanes.
 * Layers, back to front:
 * lane tints → backdrop (clears selection) → headers → connectors → cards → controls → rails → live wire.
 */
export function MapBoard({
  doc,
  dispatch,
  preview,
  metrics,
  onShowLane,
  reviewCounts,
  spotlight,
  onOpenReviews,
  testingCardIds,
  onTest,
}: MapBoardProps) {
  const boardRef = useRef<HTMLDivElement>(null);
  const { registerTextarea, focusCard, requestFocus } = useCardFocus(doc.cards);

  const addCard = useCallback(
    (col: number, linkFrom?: string) => {
      if (col < 0 || col > LAST_COLUMN) return;
      const id = createId();
      requestFocus(id);
      onShowLane(col);
      dispatch({ type: 'addCard', id, col, link: linkFrom ? { id: createId(), from: linkFrom } : undefined });
    },
    [dispatch, onShowLane, requestFocus],
  );

  const setText = useCallback((id: string, text: string) => dispatch({ type: 'setText', id, text }), [dispatch]);
  const removeCard = useCallback((id: string) => dispatch({ type: 'removeCard', id }), [dispatch]);

  const addLinked = useCallback(
    (id: string) => {
      const card = doc.cards.find((c) => c.id === id);
      if (card) addCard(card.col + 1, id);
    },
    [addCard, doc.cards],
  );

  const nudgeCard = useCallback(
    (id: string, delta: -1 | 1) => {
      const card = doc.cards.find((c) => c.id === id);
      if (!card) return;
      const ids = columnIds(doc.cards, card.col);
      const from = ids.indexOf(id);
      const to = from + delta;
      if (to < 0 || to >= ids.length) return;
      [ids[from], ids[to]] = [ids[to], ids[from]];
      dispatch({ type: 'reorder', col: card.col, ids });
    },
    [dispatch, doc.cards],
  );

  // Card heights: each card reports the height its text needs; the board caps it
  // (except for the card being edited) and stacks lanes from the result.
  const [needed, setNeeded] = useState<ReadonlyMap<string, number>>(() => new Map());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [instant, setInstant] = useState(true);
  const [measureKey, setMeasureKey] = useState(0);

  const onMeasure = useCallback((id: string, value: number) => {
    setNeeded((current) => (current.get(id) === value ? current : new Map(current).set(id, value)));
  }, []);
  const onEditing = useCallback((id: string, editing: boolean) => {
    setEditingId((current) => (editing ? id : current === id ? null : current));
  }, []);

  // No move animation while the first measurements land; re-measure once web fonts are in.
  useEffect(() => {
    const timer = window.setTimeout(() => setInstant(false), 200);
    document.fonts?.ready.then(() => setMeasureKey((key) => key + 1));
    return () => window.clearTimeout(timer);
  }, []);

  const heights = useMemo(() => {
    const result = new Map<string, number>();
    for (const card of doc.cards) {
      const want = needed.get(card.id) ?? BOARD.minCardHeight;
      const cap = card.id === editingId ? Infinity : BOARD.maxCardHeight;
      result.set(card.id, Math.max(BOARD.minCardHeight, Math.min(want, cap)));
    }
    return result;
  }, [doc.cards, editingId, needed]);

  const ix = useBoardInteractions({ doc, dispatch, metrics, heights, boardRef, focusCard, addCard });

  const layout = useMemo(() => computeLayout(doc.cards, ix.drag, metrics, heights), [doc.cards, heights, ix.drag, metrics]);
  // The board is at least as tall as its cards need, and stretches to fill the sheet,
  // so a new map doesn't start short. Lanes, rails and wires use whichever is taller.
  const contentHeight = useMemo(() => boardHeight(doc.cards, heights), [doc.cards, heights]);
  const [filledHeight, setFilledHeight] = useState(0);
  useEffect(() => {
    const element = boardRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setFilledHeight(Math.round(entry.contentRect.height)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const height = Math.max(contentHeight, filledHeight);
  const outgoing = useMemo(() => new Set(doc.links.map((link) => link.from)), [doc.links]);
  const incoming = useMemo(() => new Set(doc.links.map((link) => link.to)), [doc.links]);
  const trace = useMemo(
    () => (ix.hover && !ix.drag && !ix.wire ? lineage(doc.links, ix.hover) : null),
    [doc.links, ix.drag, ix.hover, ix.wire],
  );
  const candidateCol = ix.wire?.live ? ix.wire.fromCol + 1 : -1;

  // Connectors. A link to or from a hidden lane becomes a dashed stub to the rail.
  const offRight = new Map<string, number>();
  const offLeft = new Map<string, number>();
  const connectors = doc.links.flatMap((link) => {
    const a = layout[link.from];
    const b = layout[link.to];
    if (!a || !b) return [];
    const fromVisible = isLaneVisible(metrics, a.col);
    const toVisible = isLaneVisible(metrics, b.col);
    let start = outPort(a, metrics);
    let end = inPort(b);
    let variant: ConnectorVariant = 'full';

    if (fromVisible && !toVisible) {
      variant = 'stub';
      end = { x: rightRailEdge(metrics), y: start.y };
      offRight.set(link.from, (offRight.get(link.from) ?? 0) + 1);
    } else if (!fromVisible && toVisible) {
      variant = 'stub';
      start = { x: leftRailEdge(), y: end.y };
      offLeft.set(link.to, (offLeft.get(link.to) ?? 0) + 1);
    } else if (!fromVisible && !toVisible) {
      variant = 'hidden';
    }

    const tone: ConnectorTone =
      ix.selectedLink === link.id ? 'selected' : trace ? (trace.links.has(link.id) ? 'lit' : 'dim') : 'default';
    const moving = ix.drag?.id === link.from || ix.drag?.id === link.to;
    return [{ id: link.id, d: connectorPath(start, end), mid: midpoint(start, end), tone, variant, animated: !moving }];
  });
  const selected = connectors.find((c) => c.id === ix.selectedLink && c.variant !== 'hidden');

  const toBadges = (linksPerCard: Map<string, number>): RailBadge[] =>
    [...linksPerCard].map(([id, count]) => {
      const box = layout[id];
      return { key: id, y: box ? box.y + box.h / 2 : 0, count };
    });

  // Preview: a dashed accent link, a ghost card, and/or new text on a card.
  const previewed = new Set(preview?.cardIds ?? []);
  let ghostLink: { d: string } | null = null;
  let ghostCard: { x: number; y: number; text: string; linkD: string | null } | null = null;
  if (preview?.link && layout[preview.link.from] && layout[preview.link.to]) {
    const a = outPort(layout[preview.link.from], metrics);
    const b = inPort(layout[preview.link.to]);
    ghostLink = { d: connectorPath(a, b) };
  }
  if (preview?.newCard) {
    const { col, text, linkFrom } = preview.newCard;
    const box = { x: laneX(metrics, col), y: laneBottom(doc.cards, col, heights), h: BOARD.minCardHeight, col };
    const from = linkFrom ? layout[linkFrom] : undefined;
    ghostCard = { x: box.x, y: box.y, text, linkD: from ? connectorPath(outPort(from, metrics), inPort(box)) : null };
  }

  let wirePath: string | null = null;
  if (ix.wire?.live && layout[ix.wire.from]) {
    const snapBox = ix.wire.over ? layout[ix.wire.over] : null;
    wirePath = connectorPath(outPort(layout[ix.wire.from], metrics), snapBox ? inPort(snapBox) : ix.wire.point);
  }

  return (
    <div ref={boardRef} className={styles.board} style={{ width: metrics.width, minHeight: contentHeight }}>
      {COLUMNS.map((column, col) => (
        <LaneBackground
          key={column.key}
          x={laneX(metrics, col)}
          width={metrics.cardWidth}
          hidden={!isLaneVisible(metrics, col)}
          boardHeight={height}
          candidate={candidateCol === col}
        />
      ))}

      <div className={styles.backdrop} onPointerDown={ix.clearSelection} />

      {COLUMNS.map((column, col) => (
        <LaneHeader
          key={column.key}
          x={laneX(metrics, col)}
          width={metrics.cardWidth}
          hidden={!isLaneVisible(metrics, col)}
          column={column}
          infoOpen={ix.openInfo === col}
          onToggleInfo={() => ix.toggleInfo(col)}
          onCloseInfo={ix.closeInfo}
        />
      ))}

      <svg className={styles.connectors} width={metrics.width} height={height} aria-hidden="true">
        {connectors.map((c) => (
          <Connector
            key={c.id}
            d={c.d}
            tone={c.tone}
            variant={c.variant}
            animated={c.animated}
            onSelect={() => ix.toggleLink(c.id)}
          />
        ))}
        {ghostLink ? <path className={styles.ghostPath} d={ghostLink.d} /> : null}
        {ghostCard?.linkD ? <path className={styles.ghostPath} d={ghostCard.linkD} /> : null}
      </svg>

      {ghostCard ? (
        <div
          className={styles.ghostCard}
          style={{
            width: metrics.cardWidth,
            minHeight: BOARD.minCardHeight,
            maxHeight: BOARD.maxCardHeight,
            transform: `translate(${ghostCard.x}px, ${ghostCard.y}px)`,
          }}
          aria-hidden="true"
        >
          {ghostCard.text}
        </div>
      ) : null}

      {doc.cards.map((card) => {
        const box = layout[card.id];
        if (!box) return null;
        const column = COLUMNS[card.col];
        return (
          <Card
            key={card.id}
            card={card}
            box={box}
            width={metrics.cardWidth}
            hidden={!isLaneVisible(metrics, card.col)}
            label={column.label}
            placeholder={column.placeholder}
            canConnect={card.col < LAST_COLUMN}
            state={{
              dragging: ix.drag?.id === card.id,
              source: ix.wire?.from === card.id,
              target: ix.wire?.over === card.id,
              lit: !!trace?.cards.has(card.id),
              dimmed: !!trace && !trace.cards.has(card.id),
              hasIn: incoming.has(card.id),
              hasOut: outgoing.has(card.id),
            }}
            reviewCount={reviewCounts.get(card.id) ?? 0}
            spotlit={spotlight === card.id}
            previewed={previewed.has(card.id)}
            previewText={preview?.rewrite?.cardId === card.id ? preview.rewrite.text : null}
            clamped={(needed.get(card.id) ?? 0) > box.h + 1}
            instant={instant}
            measureKey={measureKey}
            onMeasure={onMeasure}
            onEditing={onEditing}
            testing={testingCardIds.has(card.id)}
            onTest={card.col === LAST_COLUMN ? onTest : null}
            onOpenReviews={onOpenReviews}
            registerTextarea={registerTextarea}
            onPointerDown={ix.onCardPointerDown}
            onMouseDown={ix.onCardMouseDown}
            onPortPointerDown={ix.onPortPointerDown}
            onAddLinked={addLinked}
            onHover={ix.onCardHover}
            onTextChange={setText}
            onRemove={removeCard}
            onNudge={nudgeCard}
          />
        );
      })}

      {COLUMNS.map((column, col) => (
        <AddCardButton
          key={column.key}
          x={laneX(metrics, col)}
          y={laneBottom(doc.cards, col, heights)}
          width={metrics.cardWidth}
          hidden={!isLaneVisible(metrics, col)}
          label={LANE_WORDS[col].add}
          onAdd={() => addCard(col)}
        />
      ))}

      {selected ? (
        <RemoveLinkButton
          at={selected.mid}
          onRemove={() => {
            dispatch({ type: 'removeLink', id: selected.id });
            ix.clearSelection();
          }}
        />
      ) : null}

      {hasLeftRail(metrics) ? (
        <LaneRail
          side="left"
          label={COLUMNS[metrics.start - 1].label}
          height={height}
          badges={toBadges(offLeft)}
          onShow={() => onShowLane(metrics.start - 1)}
        />
      ) : null}
      {hasRightRail(metrics) ? (
        <LaneRail
          side="right"
          label={COLUMNS[metrics.start + metrics.count].label}
          height={height}
          badges={toBadges(offRight)}
          onShow={() => onShowLane(metrics.start + metrics.count)}
        />
      ) : null}

      {wirePath ? (
        <svg className={styles.wireLayer} width={metrics.width} height={height} aria-hidden="true">
          <Wire d={wirePath} snapped={!!ix.wire?.over} />
        </svg>
      ) : null}
    </div>
  );
}
