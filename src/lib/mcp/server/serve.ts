import { handleMessage, type MapStore } from '@/lib/mcp/protocol';
import { readHistory, readStoredMap, restoreSnapshot, writeStoredMap } from '@/lib/sync/server/store';

/** One account's map, as the MCP tools see it. Assistant changes are saved as versions from 'assistant'. */
export const storeFor = (userId: string): MapStore => ({
  load: () => readStoredMap(userId),
  save: (doc, baseVersion) => writeStoredMap(userId, doc, baseVersion, { source: 'assistant' }),
  history: () => readHistory(userId),
  restore: (seq) => restoreSnapshot(userId, seq),
});

/** The site's public address, behind a proxy too (for links back to the app). */
function siteBase(request: Request) {
  const proto = request.headers.get('x-forwarded-proto');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  return proto && host ? `${proto}://${host}` : new URL(request.url).origin;
}

/**
 * Answers one MCP POST (Streamable HTTP, stateless, JSON answers, batches allowed) against a store.
 * Notifications get 202 with no body.
 */
export async function serveMcp(request: Request, store: MapStore): Promise<Response> {
  const body: unknown = await request.json().catch(() => undefined);
  if (body === undefined) {
    return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, { status: 400 });
  }
  const toolCtx = { now: new Date(), mapUrl: `${siteBase(request)}/map` };
  const messages = Array.isArray(body) ? body : [body];
  const answers = (await Promise.all(messages.map((message) => handleMessage(message, store, toolCtx)))).filter(
    (answer) => answer !== null,
  );
  if (!answers.length) return new Response(null, { status: 202 });
  return Response.json(Array.isArray(body) ? answers : answers[0]);
}
