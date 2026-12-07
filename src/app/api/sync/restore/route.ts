import { z } from 'zod';
import { requestJson } from '@/lib/server/request-body';
import { bodyFailure, fail, requireUser } from '@/lib/sync/server/http';
import { restoreSnapshot } from '@/lib/sync/server/store';

const BodySchema = z.object({ seq: z.number().int().min(1) });

/** POST /api/sync/restore: puts an earlier version back as the newest. The restore is itself a version. */
export async function POST(request: Request) {
  const user = await requireUser(request);
  if ('denied' in user) return user.denied;
  let input: unknown;
  try {
    input = await requestJson(request, 4096);
  } catch (error) {
    return bodyFailure(error);
  }
  const body = BodySchema.safeParse(input);
  if (!body.success) return fail('invalid_request', 'Say which version to restore.', 400);
  const result = await restoreSnapshot(user.userId, body.data.seq);
  if (!result?.ok) return fail('not_found', 'That version couldn’t be restored.', 404);
  return Response.json(result.stored);
}
