import { fail, requireUser } from '@/lib/sync/server/http';
import { deleteAccount } from '@/lib/sync/server/store';

/**
 * DELETE /api/account: deletes the signed-in account, its map and its history.
 * Ending the account ends its sessions too, so the browser is signed out.
 */
export async function DELETE(request: Request) {
  const user = await requireUser(request);
  if ('denied' in user) return user.denied;
  try {
    deleteAccount(user.userId);
  } catch (error) {
    console.error('[account] delete failed:', error);
    return fail('failed', 'Your account deletion couldn’t be completed. Try again.', 500);
  }
  return Response.json({ deleted: true });
}
