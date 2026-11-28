import { z } from 'zod';
import { getNudgeSettings, setNudgeSettings } from '@/lib/server/nudges';
import { fail, requireUser } from '@/lib/sync/server/http';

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
  const body = PutSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail('invalid_request', 'Say whether to turn reminders on.', 400);
  setNudgeSettings(user.userId, body.data);
  return Response.json(getNudgeSettings(user.userId));
}
