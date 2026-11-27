import { keyMatches, syncEnabled } from './store';

/** A JSON error answer, with optional extra fields. */
export const fail = (code: string, message: string, status: number, extra: object = {}) =>
  Response.json({ error: { code, message }, ...extra }, { status });

/** Null when the request carries the sync key; otherwise the error to send back. */
export function authorize(request: Request): Response | null {
  if (!syncEnabled()) return fail('not_configured', 'Syncing isn’t set up on this server.', 503);
  const key = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  return keyMatches(key) ? null : fail('unauthorized', 'That sync key doesn’t match this server.', 401);
}
