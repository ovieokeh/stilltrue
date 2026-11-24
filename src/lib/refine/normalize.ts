import { createId } from '../id';
import type { MapDoc } from '../map/types';
import { LANE_KEYS, type RefineOutput } from './schema';
import type { Review } from './types';

export interface NormalizeStats {
  received: number;
  kept: number;
  /** Card references that matched no card (the review was kept, as whole-map). */
  unknownCards: number;
  /** Proposed changes removed because they broke the map's rules. */
  droppedChanges: number;
}

/**
 * Reads a short card id however the model wrote it: "c3", "[c3]", "C3", "card c3", "3".
 * Returns the canonical "c3", or null if there's no number in it.
 */
export function parseShortId(raw: string | null): string | null {
  const match = raw?.match(/\d+/);
  return match ? `c${Number(match[0])}` : null;
}

/**
 * Turns model output into app reviews:
 * maps short ids to real ids and removes changes that break the map's rules
 * (a link that isn't between adjacent lanes, a rewrite with no target card).
 * A review is only dropped when it says nothing (empty issue); a bad card
 * reference turns it into a whole-map review instead.
 */
export function toReviews(
  output: RefineOutput,
  doc: MapDoc,
  shortToId: Map<string, string>,
): { reviews: Review[]; stats: NormalizeStats } {
  const stats: NormalizeStats = { received: output.reviews.length, kept: 0, unknownCards: 0, droppedChanges: 0 };
  const resolve = (raw: string | null) => {
    const short = parseShortId(raw);
    return short ? (shortToId.get(short) ?? null) : null;
  };
  const colOf = (id: string) => doc.cards.find((card) => card.id === id)?.col ?? -1;
  const linked = (from: string, to: string) => doc.links.some((l) => l.from === from && l.to === to);

  const reviews = output.reviews.flatMap((raw): Review[] => {
    const issue = raw.issue.trim();
    if (!issue) return [];

    const cardId = resolve(raw.card);
    if (raw.card && !cardId) stats.unknownCards += 1;

    let link: Review['link'] = null;
    if (raw.connect) {
      const from = resolve(raw.connect.from);
      const to = resolve(raw.connect.to);
      if (from && to && colOf(to) === colOf(from) + 1 && !linked(from, to)) link = { from, to };
      else stats.droppedChanges += 1;
    }

    let newCard: Review['newCard'] = null;
    if (raw.add && raw.add.text.trim()) {
      const col = LANE_KEYS.indexOf(raw.add.lane);
      const from = resolve(raw.add.linkFrom);
      newCard = { col, text: raw.add.text.trim(), linkFrom: from && colOf(from) === col - 1 ? from : null };
    }

    let rewrite: string | null = null;
    if (raw.rewrite?.trim()) {
      if (cardId) rewrite = raw.rewrite.trim();
      else stats.droppedChanges += 1;
    }

    return [{ id: createId(), kind: raw.kind, status: 'open', cardId, issue, rewrite, link, newCard }];
  });

  stats.kept = reviews.length;
  return { reviews, stats };
}
