import { turnOffWithToken } from '@/lib/server/nudges';
import { siteOrigin } from '@/lib/server/origin';
import { requestText } from '@/lib/server/request-body';
import { bodyFailure, fail } from '@/lib/sync/server/http';

/**
 * POST /api/nudges/off?u=<user>&t=<token>: turns email nudges off, no sign-in needed.
 * Mail apps call it directly for one-click unsubscribe (RFC 8058); the page at /nudges/off posts here
 * from its button. A GET only shows that page, since link scanners open links in emails.
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  let fields: FormData;
  try {
    const raw = await requestText(request, 2048, ['application/x-www-form-urlencoded', 'multipart/form-data']);
    fields = await new Response(raw, { headers: { 'Content-Type': request.headers.get('content-type')! } }).formData();
  } catch (error) {
    if (error instanceof TypeError) return fail('invalid_request', 'Invalid unsubscribe request.', 400);
    return bodyFailure(error);
  }
  const markers = fields.getAll('List-Unsubscribe');
  const oneClick = markers.length === 1 && markers[0] === 'One-Click';
  // Mail apps' one-click requests come from anywhere; the page's button must come from this site.
  if (!oneClick && request.headers.get('origin') !== siteOrigin()) return fail('invalid_origin', 'Invalid unsubscribe request.', 403);
  const ok = turnOffWithToken(url.searchParams.get('u') ?? '', url.searchParams.get('t') ?? '');
  if (oneClick) return new Response(ok ? 'Unsubscribed' : 'Not found', { status: ok ? 200 : 404 });
  return seeOther(`/nudges/off?${ok ? 'done=1' : 'failed=1'}`);
}

export function GET(request: Request) {
  return seeOther(`/nudges/off${new URL(request.url).search}`);
}

/** A relative redirect: behind the proxy, the request's own URL has the container's address, not the site's. */
const seeOther = (location: string) => new Response(null, { status: 303, headers: { Location: location } });
