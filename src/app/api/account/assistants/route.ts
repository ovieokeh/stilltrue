import { z } from 'zod';
import { requestJson } from '@/lib/server/request-body';
import { disconnect, listConnections } from '@/lib/server/connections';
import { bodyFailure, fail, requireUser } from '@/lib/sync/server/http';

/**
 * GET /api/account/assistants: the assistants connected to the signed-in account.
 * DELETE /api/account/assistants: disconnects one ({ clientId }). It loses access at once.
 */

export async function GET(request: Request) {
  const user = await requireUser(request);
  if ('denied' in user) return user.denied;
  return Response.json({ assistants: listConnections(user.userId) });
}

const DeleteSchema = z.object({ clientId: z.string().min(1) });

export async function DELETE(request: Request) {
  const user = await requireUser(request);
  if ('denied' in user) return user.denied;
  let input: unknown;
  try {
    input = await requestJson(request, 4096);
  } catch (error) {
    return bodyFailure(error);
  }
  const body = DeleteSchema.safeParse(input);
  if (!body.success) return fail('invalid_request', 'Say which assistant to disconnect.', 400);
  if (!disconnect(user.userId, body.data.clientId)) return fail('not_found', 'That assistant isn’t connected.', 404);
  return Response.json({ disconnected: true });
}
