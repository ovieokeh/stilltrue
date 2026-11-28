import { serveMcp, storeFor } from '@/lib/mcp/server/serve';
import { keyMatches, ownerUserId } from '@/lib/sync/server/store';

/**
 * POST /api/mcp/<key>: the old connector URL, for the owner's map only. The key in the path
 * (STILLTRUE_SYNC_KEY) is the only credential, so this URL is a secret. Assistants now sign in with
 * OAuth at /api/mcp instead; this stays until the owner has reconnected, then STILLTRUE_SYNC_KEY is
 * removed and it answers 404. A wrong key gets a plain 404, which gives nothing away.
 */

const notFound = () => new Response('Not found', { status: 404 });

export async function POST(request: Request, ctx: RouteContext<'/api/mcp/[key]'>) {
  const { key } = await ctx.params;
  if (!keyMatches(decodeURIComponent(key))) return notFound();
  const owner = ownerUserId();
  return serveMcp(request, owner ? storeFor(owner) : { load: async () => null, save: async () => ({ ok: false }) });
}

/** No server-sent event stream: this server only answers requests. */
export async function GET(request: Request, ctx: RouteContext<'/api/mcp/[key]'>) {
  const { key } = await ctx.params;
  if (!keyMatches(decodeURIComponent(key))) return notFound();
  return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
}

export const DELETE = GET;
