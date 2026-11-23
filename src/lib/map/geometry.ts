import { COLUMNS } from './columns';
import type { MapCard, MapLink, Point } from './types';

const LANE_COUNT = COLUMNS.length;

/** Fixed board metrics in CSS px. Card width is fluid; see fitLanes. */
export const BOARD = {
  cardHeight: 108,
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

/** Below this content width the map switches to the one-lane phone view. */
export const PHONE_MAX_WIDTH = 640;

const ROW = BOARD.cardHeight + BOARD.rowGap;
const RAIL_SPACE = BOARD.railWidth + BOARD.railInset;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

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
  };
}

export const laneX = (m: BoardMetrics, col: number) => m.originX + (col - m.start) * (m.cardWidth + BOARD.gap);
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

export const slotY = (index: number) => BOARD.top + index * ROW;

/** Card ids in a lane, top to bottom. */
export function columnIds(cards: readonly MapCard[], col: number): string[] {
  return cards
    .filter((card) => card.col === col)
    .sort((a, b) => a.ord - b.ord)
    .map((card) => card.id);
}

export function laneCounts(cards: readonly MapCard[]): number[] {
  return COLUMNS.map((_, col) => cards.filter((card) => card.col === col).length);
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
): Record<string, Box> {
  const layout: Record<string, Box> = {};

  COLUMNS.forEach((_, col) => {
    let ids = columnIds(cards, col);
    if (drag && drag.col === col) {
      ids = ids.filter((id) => id !== drag.id);
      ids.splice(drag.target, 0, drag.id);
    }
    ids.forEach((id, index) => {
      layout[id] = { x: laneX(m, col), y: slotY(index), col };
    });
  });

  if (drag && layout[drag.id]) {
    const box = layout[drag.id];
    // A little sideways give makes the card feel held, not railed.
    layout[drag.id] = { ...box, x: box.x + drag.dx * 0.12, y: drag.originY + drag.dy };
  }

  return layout;
}

export function boardHeight(cards: readonly MapCard[]): number {
  const rows = Math.max(1, ...laneCounts(cards));
  return BOARD.top + rows * ROW + BOARD.addHeight + BOARD.bottomPad;
}

/** The slot a card would land in, given its current y. */
export function slotIndex(y: number, count: number): number {
  return clamp(Math.round((y - BOARD.top) / ROW), 0, Math.max(0, count - 1));
}

export const outPort = (box: Box, m: BoardMetrics): Point => ({
  x: box.x + m.cardWidth,
  y: box.y + BOARD.cardHeight / 2,
});
export const inPort = (box: Box): Point => ({ x: box.x, y: box.y + BOARD.cardHeight / 2 });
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
    const inY = point.y >= box.y - 8 && point.y <= box.y + BOARD.cardHeight + 8;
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
