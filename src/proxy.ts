import { NextResponse, type NextRequest } from 'next/server';
import { siteOrigin } from '@/lib/server/origin';

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
// These endpoints authorize machines by OAuth, bearer tokens or signed unsubscribe links.
const protocolPaths = new Set([
  '/api/mcp', '/api/auth/oauth2/token', '/api/auth/oauth2/register',
  '/api/auth/oauth2/revoke', '/api/auth/oauth2/introspect', '/api/nudges/off',
]);

export function proxy(request: NextRequest) {
  if (safeMethods.has(request.method)) return NextResponse.next();
  const path = request.nextUrl.pathname;
  // A browser submitting one of the protocol routes still has to use its protocol's credentials.
  if (protocolPaths.has(path)) return NextResponse.next();
  let expected: string;
  try {
    expected = siteOrigin();
  } catch {
    return NextResponse.json({ error: { code: 'server_configuration', message: 'The site address is unavailable.' } }, { status: 503 });
  }
  if (request.headers.get('origin') !== expected) {
    return NextResponse.json({ error: { code: 'invalid_origin', message: 'Open StillTrue from its configured address.' } }, {
      status: 403, headers: { 'Cache-Control': 'private, no-store' },
    });
  }
  return NextResponse.next();
}

export const config = { matcher: '/api/:path*' };
