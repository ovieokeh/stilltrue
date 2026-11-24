import { z } from 'zod';
import { REVIEW_KINDS } from './types';

export const LANE_KEYS = ['goal', 'instead', 'worries', 'commitments', 'assumptions'] as const;

/**
 * What the model returns. Provider-neutral: every adapter asks for this shape.
 * Cards are referred to by the short ids in the prompt ("c3"), never real ids.
 */
export const RefineOutputSchema = z.object({
  summary: z.string().describe('One or two sentences: what is strong, and the biggest opportunity.'),
  reviews: z
    .array(
      z.object({
        kind: z.enum(REVIEW_KINDS),
        card: z
          .string()
          .nullable()
          .describe('Short id of the card this is about, written like "c3" (no brackets), or null for the whole map.'),
        issue: z.string().describe('What to improve and why, in one or two plain sentences.'),
        rewrite: z.string().nullable().describe('Full replacement text for the card, or null.'),
        connect: z
          .object({ from: z.string().describe('Short id, e.g. "c2"'), to: z.string().describe('Short id, e.g. "c5"') })
          .nullable()
          .describe('A connection to add between two existing cards in adjacent lanes, or null.'),
        add: z
          .object({
            lane: z.enum(LANE_KEYS),
            text: z.string(),
            linkFrom: z.string().nullable(),
          })
          .nullable()
          .describe('A new card to add, or null.'),
      }),
    )
    .describe('Most valuable first. At most six.'),
});

export type RefineOutput = z.infer<typeof RefineOutputSchema>;
