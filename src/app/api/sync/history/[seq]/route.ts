import { fail, requireUser } from '@/lib/sync/server/http';
import { readSnapshot } from '@/lib/sync/server/store';

/** GET /api/sync/history/<seq>: the whole map as it was in that version. */
export async function GET(request: Request, ctx: RouteContext<'/api/sync/history/[seq]'>) {
  const user = await requireUser(request);
  if ('denied' in user) return user.denied;
  const seq = Number((await ctx.params).seq);
  const doc = Number.isInteger(seq) ? await readSnapshot(user.userId, seq) : null;
  return doc ? Response.json({ doc }) : fail('not_found', 'There’s no such version.', 404);
}
