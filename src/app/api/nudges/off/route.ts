import { turnOffWithToken } from '@/lib/server/nudges';

/**
 * POST /api/nudges/off?u=<user>&t=<token>: turns email nudges off, no sign-in needed.
 * Mail apps call it directly for one-click unsubscribe (RFC 8058); the page at /nudges/off posts here
 * from its button. A GET only shows that page, since link scanners open links in emails.
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const ok = turnOffWithToken(url.searchParams.get('u') ?? '', url.searchParams.get('t') ?? '');
  const body = await request.text().catch(() => '');
  if (body.includes('List-Unsubscribe=One-Click')) return new Response(ok ? 'Unsubscribed' : 'Not found', { status: ok ? 200 : 404 });
  return seeOther(`/nudges/off?${ok ? 'done=1' : 'failed=1'}`);
}

export function GET(request: Request) {
  return seeOther(`/nudges/off${new URL(request.url).search}`);
}

/** A relative redirect: behind the proxy, the request's own URL has the container's address, not the site's. */
const seeOther = (location: string) => new Response(null, { status: 303, headers: { Location: location } });
