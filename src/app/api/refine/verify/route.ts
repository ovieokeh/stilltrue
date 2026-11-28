import { z } from 'zod';
import { RefineError } from '@/lib/refine/errors';
import { verifyCredentials } from '@/lib/refine/server/run';

const BodySchema = z.object({
  provider: z.string(),
  apiKey: z.string().optional(),
});

/**
 * POST /api/refine/verify
 * Checks that an API key works. Development can also check the local server's credentials.
 */
export async function POST(request: Request) {
  try {
    const body = BodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) throw new RefineError('invalid_request', 'The request was malformed.');
    await verifyCredentials(body.data.provider, body.data.apiKey);
    return Response.json({ ok: true });
  } catch (error) {
    if (!(error instanceof RefineError)) console.error('[refine/verify] unexpected error:', error);
    const failure = error instanceof RefineError ? error : new RefineError('provider', 'Couldn’t check the key.');
    return Response.json({ error: failure.toJSON() }, { status: failure.status });
  }
}
