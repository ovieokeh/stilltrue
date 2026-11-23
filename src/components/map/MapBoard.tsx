'use client';

import { useCallback, useMemo, useRef, type Dispatch } from 'react';
import { createId } from '@/lib/id';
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
  laneCounts,
  laneX,
  leftRailEdge,
  lineage,
  midpoint,
  outPort,
  rightRailEdge,
  slotY,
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

interface MapBoardProps {
  doc: MapDoc;
  dispatch: Dispatch<MapAction>;
  metrics: BoardMetrics;
  /** Slide the window so a lane is visible. */
  onShowLane: (col: number) => void;
}

/**
 * The board, showing a window of adjacent lanes.
 * Layers, back to front:
 * lane tints → backdrop (clears selection) → headers → connectors → cards → controls → rails → live wire.
 */
export function MapBoard({ doc, dispatch, metrics, onShowLane }: MapBoardProps) {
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

  const ix = useBoardInteractions({ doc, dispatch, metrics, boardRef, focusCard, addCard });

  const layout = useMemo(() => computeLayout(doc.cards, ix.drag, metrics), [doc.cards, ix.drag, metrics]);
  const counts = useMemo(() => laneCounts(doc.cards), [doc.cards]);
  const height = useMemo(() => boardHeight(doc.cards), [doc.cards]);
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
    [...linksPerCard].map(([id, count]) => ({ key: id, y: (layout[id]?.y ?? 0) + BOARD.cardHeight / 2, count }));

  let wirePath: string | null = null;
  if (ix.wire?.live && layout[ix.wire.from]) {
    const snapBox = ix.wire.over ? layout[ix.wire.over] : null;
    wirePath = connectorPath(outPort(layout[ix.wire.from], metrics), snapBox ? inPort(snapBox) : ix.wire.point);
  }

  return (
    <div ref={boardRef} className={styles.board} style={{ width: metrics.width, height }}>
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
      </svg>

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
          y={slotY(counts[col])}
          width={metrics.cardWidth}
          hidden={!isLaneVisible(metrics, col)}
          label={`Add to ${column.label}`}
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
