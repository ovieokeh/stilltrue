import { z } from 'zod';
import { isMapDoc } from '@/lib/map/storage';
import { keyMatches, readStoredMap, syncEnabled, writeStoredMap } from '@/lib/sync/server/store';

/**
 * GET /api/sync: the server's copy of the map (404 when there is none yet).
 * PUT /api/sync: replace it, if `baseVersion` matches the stored version (409 with the newer copy if not).
 * Both need `Authorization: Bearer <STILLTRUE_SYNC_KEY>`.
 */

const fail = (code: string, message: string, status: number, extra: object = {}) =>
  Response.json({ error: { code, message }, ...extra }, { status });

function authorize(request: Request): Response | null {
  if (!syncEnabled()) return fail('not_configured', 'Syncing isn’t set up on this server.', 503);
  const key = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  return keyMatches(key) ? null : fail('unauthorized', 'That sync key doesn’t match this server.', 401);
}

export async function GET(request: Request) {
  const denied = authorize(request);
  if (denied) return denied;
  const stored = await readStoredMap();
  return stored ? Response.json(stored) : fail('empty', 'Nothing is stored yet.', 404, { version: 0 });
}

const PutSchema = z.object({ doc: z.unknown(), baseVersion: z.number().int().min(0) });

export async function PUT(request: Request) {
  const denied = authorize(request);
  if (denied) return denied;
  const body = PutSchema.safeParse(await request.json().catch(() => null));
  if (!body.success || !isMapDoc(body.data.doc)) return fail('invalid_request', 'That isn’t a StillTrue map.', 400);
  const result = await writeStoredMap(body.data.doc, body.data.baseVersion);
  if (result.ok) return Response.json(result.stored);
  return fail('conflict', 'The map changed somewhere else first.', 409, { current: result.current });
}
