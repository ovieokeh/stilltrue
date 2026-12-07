import { toNextJsHandler } from 'better-auth/next-js';
import { normalizePathname } from '@better-auth/core/utils/url';
import { getAuth, mcpResource } from '@/lib/auth/server';
import { withDefaultResource } from '@/lib/auth/resource';
import { requestText } from '@/lib/server/request-body';
import { allowRequests, networkBuckets, type Bucket } from '@/lib/server/request-quota';
import { bodyFailure, fail, requireUser } from '@/lib/sync/server/http';
import { z } from 'zod';

const accountMutations = new Set([
  '/sign-out', '/update-user', '/delete-user', '/change-email', '/change-password', '/set-password',
  '/revoke-session', '/revoke-sessions', '/revoke-other-sessions',
  '/passkey/verify-registration', '/passkey/delete-passkey', '/passkey/update-passkey', '/oauth2/consent',
]);

// OAuth's token-style endpoints take form bodies; everything else here takes JSON.
const formEndpoints = new Set(['/oauth2/token', '/oauth2/revoke', '/oauth2/introspect']);
const codeRequest = z.object({ type: z.literal('sign-in'), email: z.email().max(254) });
const TEN_MINUTES = 10 * 60_000;

const tooManyRequests = () => fail('rate_limited', 'Too many requests. Try again in a few minutes.', 429);

const parseJson = (raw?: string): unknown => {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

/** The same request with its already-read body, for Better Auth to read again. */
function withBody(request: Request, body?: string): Request {
  const headers = new Headers(request.headers);
  headers.delete('content-length');
  return new Request(request.url, { method: request.method, headers, body, signal: request.signal });
}

/** Better Auth's endpoints: sign-in codes, passkeys, sessions, and OAuth for assistants (/api/auth/oauth2/…). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.search.length > 16_384) return fail('request_too_large', 'The request is too large.', 413);
  // An authorize request naming a client by URL makes this server fetch that client's document. Limit how often.
  if (
    normalizePathname(request.url, '/api/auth') === '/oauth2/authorize' &&
    url.searchParams.get('client_id')?.startsWith('https:') &&
    !allowRequests(networkBuckets(request, 'client-metadata', 20, 90), TEN_MINUTES)
  ) {
    return tooManyRequests();
  }
  return toNextJsHandler(await getAuth()).GET(await withDefaultResource(request, mcpResource()));
}

export async function POST(request: Request) {
  const path = normalizePathname(request.url, '/api/auth');
  let raw: string | undefined;
  if (request.body) {
    try {
      raw = await requestText(request, 64 * 1024, [formEndpoints.has(path) ? 'application/x-www-form-urlencoded' : 'application/json']);
    } catch (error) {
      return bodyFailure(error);
    }
  }
  if (path === '/email-otp/send-verification-otp') {
    const parsed = codeRequest.safeParse(parseJson(raw));
    if (!parsed.success) return fail('invalid_request', 'Enter an email address to sign in.', 400);
    // A few codes per address, so nobody can flood someone's inbox; and a ceiling for the whole site.
    const buckets: Bucket[] = [['code-recipient', parsed.data.email.toLowerCase(), 4], ...networkBuckets(request, 'code', 20, 80)];
    if (!allowRequests(buckets, TEN_MINUTES)) return tooManyRequests();
  }
  if (path === '/oauth2/register' && !allowRequests(networkBuckets(request, 'registration', 20, 90), TEN_MINUTES)) {
    return tooManyRequests();
  }
  const prepared = withBody(request, raw);
  if (accountMutations.has(path)) {
    const user = await requireUser(prepared);
    if ('denied' in user) return user.denied;
  }
  return toNextJsHandler(await getAuth()).POST(await withDefaultResource(prepared, mcpResource()));
}
