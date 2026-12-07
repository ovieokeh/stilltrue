import { z } from 'zod';
import { requestJson } from '@/lib/server/request-body';
import { providerInfo } from '@/lib/refine/catalog';
import { RefineError } from '@/lib/refine/errors';
import { MAX_PAST_REVIEWS, PastReviewSchema } from '@/lib/refine/schema';
import { runRefine } from '@/lib/refine/server/run';
import type { RefineRequest } from '@/lib/refine/types';
import { isMapDoc } from '@/lib/map/storage';
import { checkBoundAccount } from '@/lib/sync/server/http';

const BodySchema = z.object({
  provider: z.string(),
  model: z.string(),
  apiKey: z.string().optional(),
  doc: z.unknown(),
  past: z.array(PastReviewSchema).max(MAX_PAST_REVIEWS).optional(),
});

/**
 * POST /api/refine
 * Reviews a map with the user's chosen provider and key.
 * The key is used for this one request and never stored or logged.
 */
export async function POST(request: Request) {
  const denied = await checkBoundAccount(request);
  if (denied) return denied;
  try {
    const body = BodySchema.safeParse(await requestJson(request, 1024 * 1024).catch(() => null));
    if (!body.success || !isMapDoc(body.data.doc) || !providerInfo(body.data.provider)) {
      throw new RefineError('invalid_request', 'The request was malformed.');
    }
    const result = await runRefine(body.data as RefineRequest);
    return Response.json(result);
  } catch (error) {
    if (!(error instanceof RefineError)) console.error('[refine] unexpected error:', error);
    const failure = error instanceof RefineError ? error : new RefineError('provider', 'Refine failed unexpectedly.');
    return Response.json({ error: failure.toJSON() }, { status: failure.status });
  }
}
