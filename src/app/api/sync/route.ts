import { z } from 'zod';
import { requestJson } from '@/lib/server/request-body';
import { isMapDoc } from '@/lib/map/storage';
import { bodyFailure, fail, requireUser } from '@/lib/sync/server/http';
import { readStoredMap, writeStoredMap } from '@/lib/sync/server/store';

/**
 * GET /api/sync: the signed-in account's map (404 when there is none yet).
 * PUT /api/sync: replace it, if `baseVersion` matches the stored version (409 with the newer copy if not).
 */

export async function GET(request: Request) {
  const user = await requireUser(request);
  if ('denied' in user) return user.denied;
  const stored = await readStoredMap(user.userId);
  return stored ? Response.json(stored) : fail('empty', 'Nothing is stored yet.', 404, { version: 0 });
}

const PutSchema = z.object({ doc: z.unknown(), baseVersion: z.number().int().min(0) });

export async function PUT(request: Request) {
  const user = await requireUser(request);
  if ('denied' in user) return user.denied;
  let input: unknown;
  try {
    input = await requestJson(request, 1024 * 1024);
  } catch (error) {
    return bodyFailure(error);
  }
  const body = PutSchema.safeParse(input);
  if (!body.success || !isMapDoc(body.data.doc)) return fail('invalid_request', 'That isn’t a StillTrue map.', 400);
  const result = await writeStoredMap(user.userId, body.data.doc, body.data.baseVersion, { source: 'app' });
  if (result.ok) return Response.json(result.stored);
  if ('accountMissing' in result) return fail('unauthorized', 'This account is no longer signed in.', 401);
  return fail('conflict', 'The map changed somewhere else first.', 409, { current: result.current });
}
