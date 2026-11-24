import type { MapDoc } from '../map/types';
import type { ProviderId } from './catalog';

/**
 * sharpen  wording is vague or doesn't fit the lane
 * deepen   go one level further (e.g. an assumption that restates a worry)
 * split    one card holds two things
 * reframe  right idea, wrong form for this lane
 * connect  a missing or doubtful connection
 * add      something the chain is missing
 */
export const REVIEW_KINDS = ['sharpen', 'deepen', 'split', 'reframe', 'connect', 'add'] as const;
export type ReviewKind = (typeof REVIEW_KINDS)[number];

export type ReviewStatus = 'open' | 'applied' | 'dismissed';

/** One suggestion, about a card or (cardId null) the whole map. */
export interface Review {
  id: string;
  kind: ReviewKind;
  status: ReviewStatus;
  /** When it was applied or dismissed. */
  resolvedAt?: string;
  cardId: string | null;
  issue: string;
  /** Replacement text for the card. */
  rewrite: string | null;
  /** A connection to add between existing cards. */
  link: { from: string; to: string } | null;
  /** A card to add. */
  newCard: { col: number; text: string; linkFrom: string | null } | null;
}

export interface RefineResult {
  summary: string;
  reviews: Review[];
  provider: ProviderId;
  model: string;
  createdAt: string;
}

/** Most past suggestions the client sends, and the server accepts, per request. */
export const MAX_PAST_REVIEWS = 30;

/** A suggestion the author already applied or dismissed, sent so the next review doesn't repeat it. */
export type PastReview = Pick<Review, 'kind' | 'cardId' | 'issue' | 'rewrite' | 'link' | 'newCard'> & {
  status: 'applied' | 'dismissed';
};

export interface RefineRequest {
  provider: ProviderId;
  model: string;
  /** Omitted to let the server use its own credentials (env var or CLI login). */
  apiKey?: string;
  doc: MapDoc;
  /** Recently applied and dismissed suggestions, most recent first. */
  past?: PastReview[];
}

export type RefineErrorCode =
  | 'invalid_request'
  | 'no_credentials'
  | 'auth'
  | 'forbidden'
  | 'rate_limit'
  | 'overloaded'
  | 'refused'
  | 'incomplete'
  | 'network'
  | 'provider';

export interface RefineErrorInfo {
  code: RefineErrorCode;
  message: string;
}
