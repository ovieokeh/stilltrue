import { authorize } from '@/lib/sync/server/http';
import { readHistory } from '@/lib/sync/server/store';

/** GET /api/sync/history: every version, oldest first, with who changed what. */
export async function GET(request: Request) {
  const denied = authorize(request);
  if (denied) return denied;
  return Response.json({ entries: await readHistory() });
}
