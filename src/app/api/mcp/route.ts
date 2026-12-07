import { requireMcpAuth } from '@better-auth/mcp';
import { getAuth, mcpResource } from '@/lib/auth/server';
import { serveMcp, storeFor } from '@/lib/mcp/server/serve';
import { isConnected } from '@/lib/server/connections';

// Requests being answered right now, per account and in all. Keeps one account from tying up the server.
const MAX_PER_ACCOUNT = 4;
const MAX_TOTAL = 12;
const state = globalThis as typeof globalThis & { stilltrueMcpWork?: { total: number; accounts: Map<string, number> } };
const work = (state.stilltrueMcpWork ??= { total: 0, accounts: new Map() });

async function limited(userId: string, answer: () => Promise<Response>): Promise<Response> {
  const active = work.accounts.get(userId) ?? 0;
  if (work.total >= MAX_TOTAL || active >= MAX_PER_ACCOUNT) {
    return Response.json(
      { jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Too many active requests' } },
      { status: 429, headers: { 'Retry-After': '2' } },
    );
  }
  work.total++;
  work.accounts.set(userId, active + 1);
  try {
    return await answer();
  } finally {
    work.total--;
    const remaining = (work.accounts.get(userId) ?? 1) - 1;
    if (remaining) work.accounts.set(userId, remaining);
    else work.accounts.delete(userId);
  }
}

/**
 * POST /api/mcp: StillTrue's MCP server for assistants signed in with OAuth (ChatGPT, Claude).
 * Without a valid access token it answers 401 with a WWW-Authenticate header that points the assistant
 * to /.well-known/oauth-protected-resource/api/mcp, which starts sign-in. A valid token reads and
 * changes the map of the account that allowed it, for as long as that connection stays allowed.
 */
export async function POST(request: Request) {
  const auth = await getAuth();
  const protectedHandler = requireMcpAuth(
    auth,
    (req, claims) => {
      const userId = typeof claims.sub === 'string' ? claims.sub : '';
      const clientId = typeof claims.azp === 'string' ? claims.azp : typeof claims.client_id === 'string' ? claims.client_id : '';
      // Disconnecting in the app (or deleting the account) ends access at once, not when the token expires.
      if (!userId || !clientId || !isConnected(userId, clientId)) return disconnected();
      return limited(userId, () => serveMcp(req, storeFor(userId)));
    },
    { resource: mcpResource() },
  );
  return protectedHandler(request);
}

/** No server-sent event stream: this server only answers requests. */
export function GET() {
  return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
}

export const DELETE = GET;

function disconnected() {
  const metadata = new URL('/.well-known/oauth-protected-resource/api/mcp', mcpResource()).toString();
  return Response.json(
    { jsonrpc: '2.0', id: null, error: { code: -32001, message: 'This assistant is no longer connected to StillTrue. Connect it again.' } },
    {
      status: 401,
      headers: {
        'WWW-Authenticate': `Bearer error="invalid_token", error_description="connection revoked", resource_metadata="${metadata}"`,
      },
    },
  );
}
