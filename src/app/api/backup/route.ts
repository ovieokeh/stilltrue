import { getDb } from '@/lib/server/db';
import { fail, requireUser } from '@/lib/sync/server/http';
import { ownerUserId } from '@/lib/sync/server/store';

/**
 * GET /api/backup: a copy of the whole database, as it is right now, for keeping off the server.
 * Only the owner (STILLTRUE_OWNER_EMAIL), signed in, can download it.
 */
export async function GET(request: Request) {
  const user = await requireUser(request);
  if ('denied' in user) return user.denied;
  if (user.userId !== ownerUserId()) return fail('forbidden', 'Only the server’s owner can download backups.', 403);
  const copy = getDb().serialize();
  const name = `stilltrue-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.db`;
  return new Response(new Uint8Array(copy), {
    headers: {
      'Content-Type': 'application/vnd.sqlite3',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'no-store',
    },
  });
}
