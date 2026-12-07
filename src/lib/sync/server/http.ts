import { EXPECTED_ACCOUNT } from '@/lib/auth/account';
import { userIdFor } from '@/lib/auth/server';
import { InvalidBody } from '@/lib/server/request-body';

/** A JSON error answer, with optional extra fields. */
export const fail = (code: string, message: string, status: number, extra: object = {}) =>
  Response.json({ error: { code, message }, ...extra }, { status });

/** The answer for a body that's too large, the wrong type or unreadable. Rethrows anything else. */
export function bodyFailure(error: unknown) {
  if (!(error instanceof InvalidBody)) throw error;
  return fail(error.status === 413 ? 'request_too_large' : 'invalid_request', error.message, error.status);
}

/** The signed-in user's id, or the error to send back. */
export async function requireUser(request: Request): Promise<{ userId: string } | { denied: Response }> {
  const userId = await userIdFor(request);
  if (!userId) return { denied: fail('unauthorized', 'Sign in to continue.', 401) };
  if (request.headers.get(EXPECTED_ACCOUNT) !== userId) {
    return { denied: fail('account_changed', 'The account in this tab changed. Try again in the current workspace.', 409) };
  }
  return { userId };
}

/** Signed-out AI requests can still use a supplied provider key. Bound requests must match the session. */
export async function checkBoundAccount(request: Request): Promise<Response | undefined> {
  if (!request.headers.has(EXPECTED_ACCOUNT)) return;
  const user = await requireUser(request);
  return 'denied' in user ? user.denied : undefined;
}
