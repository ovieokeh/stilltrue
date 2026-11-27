import { handleMessage } from '@/lib/mcp/protocol';
import type { MapStore } from '@/lib/mcp/protocol';
import { keyMatches, ownerUserId, readHistory, readStoredMap, restoreSnapshot, writeStoredMap } from '@/lib/sync/server/store';

/**
 * POST /api/mcp/<key>: StillTrue's MCP server (Streamable HTTP, stateless, JSON answers), for the owner's map.
 * The key in the path (STILLTRUE_SYNC_KEY) is the only credential, so this URL is a secret. It gives way to
 * OAuth sign-in for assistants next. A wrong key gets
 * a plain 404, which gives nothing away and doesn't send clients looking for OAuth.
 */

const notFound = () => new Response('Not found', { status: 404 });

export async function POST(request: Request, ctx: RouteContext<'/api/mcp/[key]'>) {
  const { key } = await ctx.params;
  if (!keyMatches(decodeURIComponent(key))) return notFound();

  const body: unknown = await request.json().catch(() => undefined);
  if (body === undefined) {
    return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, { status: 400 });
  }

  const origin = new URL(request.url).origin;
  const proto = request.headers.get('x-forwarded-proto');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  const base = proto && host ? `${proto}://${host}` : origin;
  const toolCtx = { now: new Date(), mapUrl: `${base}/map` };
  // Until assistants sign in with OAuth, this URL reads the owner's map (STILLTRUE_OWNER_EMAIL).
  const owner = ownerUserId();
  const store: MapStore = owner
    ? {
        load: () => readStoredMap(owner),
        save: (doc, baseVersion) => writeStoredMap(owner, doc, baseVersion, { source: 'assistant' }),
        history: () => readHistory(owner),
        restore: (seq) => restoreSnapshot(owner, seq),
      }
    : { load: async () => null, save: async () => ({ ok: false }) };

  const messages = Array.isArray(body) ? body : [body];
  const answers = (await Promise.all(messages.map((message) => handleMessage(message, store, toolCtx)))).filter(
    (answer) => answer !== null,
  );
  if (!answers.length) return new Response(null, { status: 202 });
  return Response.json(Array.isArray(body) ? answers : answers[0]);
}

/** No server-sent event stream: this server only answers requests. */
export async function GET(request: Request, ctx: RouteContext<'/api/mcp/[key]'>) {
  const { key } = await ctx.params;
  if (!keyMatches(decodeURIComponent(key))) return notFound();
  return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
}

export const DELETE = GET;
