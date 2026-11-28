import { oauthProviderAuthServerMetadata, oauthProviderOpenIdConfigMetadata } from '@better-auth/oauth-provider';
import { getAuth } from '@/lib/auth/server';

/**
 * OAuth discovery for assistants, at the site root where clients look for it:
 * - /.well-known/oauth-protected-resource/api/mcp: which server signs people in for the MCP server.
 * - /.well-known/oauth-authorization-server/api/auth: that server's endpoints.
 * Better Auth's plugins answer both when handed the request. Some clients also try the bare
 * /.well-known/oauth-authorization-server and /.well-known/openid-configuration, so those get the same
 * metadata. Everything else is a 404.
 */
export async function GET(request: Request) {
  const auth = await getAuth();
  const path = new URL(request.url).pathname;
  if (path === '/.well-known/oauth-authorization-server') return oauthProviderAuthServerMetadata(auth)(request);
  if (path === '/.well-known/openid-configuration') return oauthProviderOpenIdConfigMetadata(auth)(request);
  if (path.startsWith('/.well-known/oauth-protected-resource') || path.startsWith('/.well-known/oauth-authorization-server/')) {
    return auth.handler(request);
  }
  return new Response('Not found', { status: 404 });
}
