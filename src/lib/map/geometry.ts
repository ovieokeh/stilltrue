import { COLUMNS } from './columns';
import type { MapCard, MapLink, Point } from './types';

const LANE_COUNT = COLUMNS.length;

/** Board metrics in CSS px. Card width is fluid (see fitLanes); card height follows its text. */
export const BOARD = {
  /** A one- or two-line card. */
  minCardHeight: 68,
  /** About eight lines. Taller text is faded at the bottom until the card is being edited. */
  maxCardHeight: 200,
  rowGap: 14,
  /** Space above the first card, for lane headers. */
  top: 56,
  addHeight: 44,
  bottomPad: 24,
  gap: 56,
  minCardWidth: 196,
  maxCardWidth: 260,
  railWidth: 40,
  /** Space between a rail and the nearest lane. */
  railInset: 16,
} as const;

/** Card text longer than this gets a quiet "consider splitting" hint. */
export const LONG_CARD_CHARS = 160;

/** Below this content width the map switches to the one-lane phone view. */
export const PHONE_MAX_WIDTH = 640;

const RAIL_SPACE = BOARD.railWidth + BOARD.railInset;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Displayed height of each card, by id. Cards not yet measured use the minimum. */
export type Heights = ReadonlyMap<string, number>;
export const heightOf = (heights: Heights, id: string) => heights.get(id) ?? BOARD.minCardHeight;

/**
 * The board shows a window of adjacent lanes.
 * `start` is the first visible lane; `count` lanes fit at once.
 */
export interface BoardMetrics {
  width: number;
  cardWidth: number;
  count: number;
  start: number;
  /** x of the first visible lane. */
  originX: number;
  /** Space between lanes. */
  gap: number;
}

/**
 * How many lanes fit in a width without cards dropping below minCardWidth.
 * When some lanes are hidden, rails take space on both sides.
 */
export function fitLanes(width: number): { count: number; cardWidth: number } {
  for (let count = LANE_COUNT; count >= 1; count--) {
    const rails = count < LANE_COUNT ? 2 * RAIL_SPACE : 0;
    const cardWidth = (width - rails - (count - 1) * BOARD.gap) / count;
    if (cardWidth >= BOARD.minCardWidth || count === 1) {
      return { count, cardWidth: Math.floor(Math.min(BOARD.maxCardWidth, cardWidth)) };
    }
  }
  return { count: 1, cardWidth: BOARD.minCardWidth };
}

export function boardMetrics(width: number, start: number): BoardMetrics {
  const { count, cardWidth } = fitLanes(width);
  const used = count * cardWidth + (count - 1) * BOARD.gap;
  const rails = count < LANE_COUNT ? RAIL_SPACE : 0;
  return {
    width,
    cardWidth,
    count,
    start: clamp(start, 0, LANE_COUNT - count),
    originX: rails + (width - 2 * rails - used) / 2,
    gap: BOARD.gap,
  };
}

/** Lanes in Fit all mode are closer together, so all five fit. */
const FIT_ALL_GAP = 28;

/** True when the width already shows all five lanes, so Fit all has nothing to do. */
export const fitsAllLanes = (width: number) => fitLanes(width).count === LANE_COUNT;

/** All five lanes at once, narrower than usual if need be. No rails. */
export function fitAllMetrics(width: number): BoardMetrics {
  if (fitsAllLanes(width)) return boardMetrics(width, 0);
  const cardWidth = Math.floor(Math.min(BOARD.maxCardWidth, (width - (LANE_COUNT - 1) * FIT_ALL_GAP) / LANE_COUNT));
  const used = LANE_COUNT * cardWidth + (LANE_COUNT - 1) * FIT_ALL_GAP;
  return { width, cardWidth, count: LANE_COUNT, start: 0, originX: (width - used) / 2, gap: FIT_ALL_GAP };
}

export const laneX = (m: BoardMetrics, col: number) => m.originX + (col - m.start) * (m.cardWidth + m.gap);
export const isLaneVisible = (m: BoardMetrics, col: number) => col >= m.start && col < m.start + m.count;
export const hasLeftRail = (m: BoardMetrics) => m.count < LANE_COUNT && m.start > 0;
export const hasRightRail = (m: BoardMetrics) => m.count < LANE_COUNT && m.start + m.count < LANE_COUNT;
export const leftRailEdge = () => BOARD.railWidth;
export const rightRailEdge = (m: BoardMetrics) => m.width - BOARD.railWidth;

/** The window start that brings a lane into view, moving as little as possible. */
export function windowStartFor(m: BoardMetrics, col: number): number {
  if (col < m.start) return col;
  if (col >= m.start + m.count) return col - m.count + 1;
  return m.start;
}

export interface Box {
  x: number;
  y: number;
  /** Displayed height. */
  h: number;
  col: number;
}

/** A card being dragged within its lane. */
export interface DragState {
  id: string;
  col: number;
  /** The card's y when the drag started. */
  originY: number;
  dx: number;
  dy: number;
  /** Slot the card would drop into. */
  target: number;
}

/** Card ids in a lane, top to bottom. */
export function columnIds(cards: readonly MapCard[], col: number): string[] {
  return cards
    .filter((card) => card.col === col)
    .sort((a, b) => a.ord - b.ord)
    .map((card) => card.id);
}

/** Where a stack of cards would sit, top to bottom: each card's y. */
function stackYs(ids: readonly string[], heights: Heights): number[] {
  const ys: number[] = [];
  let y = BOARD.top;
  for (const id of ids) {
    ys.push(y);
    y += heightOf(heights, id) + BOARD.rowGap;
  }
  return ys;
}

/** The y just below a lane's last card (where its "add" button sits). */
export function laneBottom(cards: readonly MapCard[], col: number, heights: Heights): number {
  return columnIds(cards, col).reduce<number>((y, id) => y + heightOf(heights, id) + BOARD.rowGap, BOARD.top);
}

/**
 * Where every card sits, including cards in hidden lanes (off to either side).
 * While dragging, the dragged card follows the pointer
 * and its lane-mates make room at the target slot.
 */
export function computeLayout(
  cards: readonly MapCard[],
  drag: DragState | null,
  m: BoardMetrics,
  heights: Heights,
): Record<string, Box> {
  const layout: Record<string, Box> = {};

  COLUMNS.forEach((_, col) => {
    let ids = columnIds(cards, col);
    if (drag && drag.col === col) {
      ids = ids.filter((id) => id !== drag.id);
      ids.splice(drag.target, 0, drag.id);
    }
    const ys = stackYs(ids, heights);
    ids.forEach((id, index) => {
      layout[id] = { x: laneX(m, col), y: ys[index], h: heightOf(heights, id), col };
    });
  });

  if (drag && layout[drag.id]) {
    const box = layout[drag.id];
    // A little sideways give makes the card feel held, not railed.
    layout[drag.id] = { ...box, x: box.x + drag.dx * 0.12, y: drag.originY + drag.dy };
  }

  return layout;
}

export function boardHeight(cards: readonly MapCard[], heights: Heights): number {
  const tallest = Math.max(...COLUMNS.map((_, col) => laneBottom(cards, col, heights)));
  return tallest + BOARD.addHeight + BOARD.bottomPad;
}

/**
 * The slot a dragged card would drop into: before the first lane-mate
 * whose middle is below the dragged card's middle.
 */
export function dropIndex(
  cards: readonly MapCard[],
  col: number,
  draggedId: string,
  draggedMiddleY: number,
  heights: Heights,
): number {
  const others = columnIds(cards, col).filter((id) => id !== draggedId);
  const ys = stackYs(others, heights);
  const index = others.findIndex((id, i) => draggedMiddleY < ys[i] + heightOf(heights, id) / 2);
  return index === -1 ? others.length : index;
}

export const outPort = (box: Box, m: BoardMetrics): Point => ({ x: box.x + m.cardWidth, y: box.y + box.h / 2 });
export const inPort = (box: Box): Point => ({ x: box.x, y: box.y + box.h / 2 });
export const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** A horizontal S-curve between two points. */
export function connectorPath(a: Point, b: Point): string {
  const bend = Math.max(22, (b.x - a.x) * 0.5);
  return `M${a.x} ${a.y} C${a.x + bend} ${a.y}, ${b.x - bend} ${b.y}, ${b.x} ${b.y}`;
}

/** The card under a point, with a forgiving margin. */
export function cardAt(
  point: Point,
  ids: readonly string[],
  layout: Record<string, Box>,
  cardWidth: number,
): string | null {
  for (const id of ids) {
    const box = layout[id];
    if (!box) continue;
    const inX = point.x >= box.x - 16 && point.x <= box.x + cardWidth + 16;
    const inY = point.y >= box.y - 8 && point.y <= box.y + box.h + 8;
    if (inX && inY) return id;
  }
  return null;
}

/** Everything upstream and downstream of a card. */
export function lineage(links: readonly MapLink[], id: string) {
  const cards = new Set([id]);
  const linkIds = new Set<string>();

  const walk = (forward: boolean) => {
    const stack = [id];
    while (stack.length) {
      const current = stack.pop()!;
      for (const link of links) {
        const [near, far] = forward ? [link.from, link.to] : [link.to, link.from];
        if (near !== current) continue;
        linkIds.add(link.id);
        if (!cards.has(far)) {
          cards.add(far);
          stack.push(far);
        }
      }
    }
  };

  walk(true);
  walk(false);
  return { cards, links: linkIds };
}
