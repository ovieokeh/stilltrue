import { requireUser } from '@/lib/sync/server/http';
import { readHistory } from '@/lib/sync/server/store';

/** GET /api/sync/history: every version of the signed-in account's map, oldest first. */
export async function GET(request: Request) {
  const user = await requireUser(request);
  if ('denied' in user) return user.denied;
  return Response.json({ entries: await readHistory(user.userId) });
}
