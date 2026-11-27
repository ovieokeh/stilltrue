import { z } from 'zod';
import { authorize, fail } from '@/lib/sync/server/http';
import { restoreSnapshot } from '@/lib/sync/server/store';

const BodySchema = z.object({ seq: z.number().int().min(1) });

/** POST /api/sync/restore: puts an earlier version back as the newest. The restore is itself a version. */
export async function POST(request: Request) {
  const denied = authorize(request);
  if (denied) return denied;
  const body = BodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail('invalid_request', 'Say which version to restore.', 400);
  const result = await restoreSnapshot(body.data.seq);
  if (!result?.ok) return fail('not_found', 'That version couldn’t be restored.', 404);
  return Response.json(result.stored);
}
