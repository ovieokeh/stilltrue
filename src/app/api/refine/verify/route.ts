import { z } from 'zod';
import { requestJson } from '@/lib/server/request-body';
import { RefineError } from '@/lib/refine/errors';
import { verifyCredentials } from '@/lib/refine/server/run';
import { checkBoundAccount } from '@/lib/sync/server/http';

const BodySchema = z.object({
  provider: z.string(),
  apiKey: z.string().optional(),
});

/**
 * POST /api/refine/verify
 * Checks that an API key (or the server's own credentials) works. Costs no tokens.
 */
export async function POST(request: Request) {
  const denied = await checkBoundAccount(request);
  if (denied) return denied;
  try {
    const body = BodySchema.safeParse(await requestJson(request, 8192).catch(() => null));
    if (!body.success) throw new RefineError('invalid_request', 'The request was malformed.');
    await verifyCredentials(body.data.provider, body.data.apiKey);
    return Response.json({ ok: true });
  } catch (error) {
    if (!(error instanceof RefineError)) console.error('[refine/verify] unexpected error:', error);
    const failure = error instanceof RefineError ? error : new RefineError('provider', 'Couldn’t check the key.');
    return Response.json({ error: failure.toJSON() }, { status: failure.status });
  }
}
