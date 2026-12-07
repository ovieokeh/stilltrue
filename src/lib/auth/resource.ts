/**
 * Prepares assistant OAuth requests before Better Auth sees them.
 *
 * 1. Fills in the MCP resource when an assistant leaves it out.
 *
 *
 * Access tokens are only issued for a named resource (RFC 8707 `resource`); without one, Better Auth
 * issues an opaque token that /api/mcp can't accept. The MCP spec says clients must send it, but not
 * all do. This server protects exactly one resource, so a missing `resource` can only mean that one.
 */

const AUTHORIZE = /\/oauth2\/authorize$/;
const TOKEN = /\/oauth2\/token$/;

/**
 * How far ahead of this server's clock a client's signed request may be stamped and still be accepted.
 *
 * Assistants such as ChatGPT sign token requests with a "not valid before" time (`nbf`) of now. Better Auth
 * checks it with no allowance, so a server clock even a second slow rejects every request (it reports
 * "client assertion signature verification failed"). This happened in December 2026, when the host's time
 * sync was off. Waiting until that moment passes is safe: the signature is still checked in full, the
 * assertion expires within a minute, and it can only be used once.
 */
export const MAX_CLOCK_AHEAD_MS = 5000;

/** How long to wait before a client assertion becomes valid on this server's clock. 0 if it already is. */
export function assertionWaitMs(assertion: string | null, now = Date.now()): number {
  if (!assertion) return 0;
  try {
    const claims = JSON.parse(Buffer.from(assertion.split('.')[1] ?? '', 'base64url').toString('utf8')) as { nbf?: unknown; iat?: unknown };
    const validFrom = Math.max(...[claims.nbf, claims.iat].map((value) => (typeof value === 'number' ? value * 1000 : 0)));
    const ahead = validFrom - now;
    // A little past the stamped second, since `nbf` is compared in whole seconds.
    return ahead > 0 && ahead <= MAX_CLOCK_AHEAD_MS ? ahead + 1000 : 0;
  } catch {
    return 0;
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A copy of the request with `resource` added where it's missing, or the same request. */
export async function withDefaultResource(request: Request, resource: string): Promise<Request> {
  const url = new URL(request.url);

  if (AUTHORIZE.test(url.pathname) && request.method === 'GET') {
    if (url.searchParams.has('resource')) return request;
    url.searchParams.set('resource', resource);
    return new Request(url, request);
  }

  const type = request.headers.get('content-type') ?? '';
  if (TOKEN.test(url.pathname) && request.method === 'POST' && type.includes('application/x-www-form-urlencoded')) {
    const body = new URLSearchParams(await request.text());
    const grant = body.get('grant_type');
    if (!body.has('resource') && (grant === 'authorization_code' || grant === 'refresh_token')) body.set('resource', resource);
    // A client clock slightly ahead of ours: wait for its signed request to become valid here.
    const wait = assertionWaitMs(body.get('client_assertion'));
    if (wait) await sleep(wait);
    const headers = new Headers(request.headers);
    headers.delete('content-length');
    return new Request(url, { method: 'POST', headers, body: body.toString() });
  }

  return request;
}
