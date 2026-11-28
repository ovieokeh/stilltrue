/**
 * Fills in the MCP resource when an assistant leaves it out.
 *
 * Access tokens are only issued for a named resource (RFC 8707 `resource`); without one, Better Auth
 * issues an opaque token that /api/mcp can't accept. The MCP spec says clients must send it, but not
 * all do. This server protects exactly one resource, so a missing `resource` can only mean that one.
 */

const AUTHORIZE = /\/oauth2\/authorize$/;
const TOKEN = /\/oauth2\/token$/;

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
    const headers = new Headers(request.headers);
    headers.delete('content-length');
    return new Request(url, { method: 'POST', headers, body: body.toString() });
  }

  return request;
}
