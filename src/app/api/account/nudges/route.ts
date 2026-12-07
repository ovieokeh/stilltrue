import { z } from 'zod';
import { requestJson } from '@/lib/server/request-body';
import { getNudgeSettings, setNudgeSettings } from '@/lib/server/nudges';
import { bodyFailure, fail, requireUser } from '@/lib/sync/server/http';

/** GET/PUT /api/account/nudges: whether the signed-in account gets email nudges, and its time zone. */

export async function GET(request: Request) {
  const user = await requireUser(request);
  if ('denied' in user) return user.denied;
  return Response.json(getNudgeSettings(user.userId));
}

const PutSchema = z.object({ enabled: z.boolean(), timeZone: z.string().max(64) });

export async function PUT(request: Request) {
  const user = await requireUser(request);
  if ('denied' in user) return user.denied;
  let input: unknown;
  try {
    input = await requestJson(request, 4096);
  } catch (error) {
    return bodyFailure(error);
  }
  const body = PutSchema.safeParse(input);
  if (!body.success) return fail('invalid_request', 'Say whether to turn reminders on.', 400);
  setNudgeSettings(user.userId, body.data);
  return Response.json(getNudgeSettings(user.userId));
}
