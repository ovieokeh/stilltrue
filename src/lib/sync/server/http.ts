import { userIdFor } from '@/lib/auth/server';

/** A JSON error answer, with optional extra fields. */
export const fail = (code: string, message: string, status: number, extra: object = {}) =>
  Response.json({ error: { code, message }, ...extra }, { status });

/** The signed-in user's id, or the error to send back. */
export async function requireUser(request: Request): Promise<{ userId: string } | { denied: Response }> {
  const userId = await userIdFor(request);
  return userId ? { userId } : { denied: fail('unauthorized', 'Sign in to sync your map.', 401) };
}
