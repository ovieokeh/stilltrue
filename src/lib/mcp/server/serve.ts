import { handleMessage, type MapStore } from '@/lib/mcp/protocol';
import { siteOrigin } from '@/lib/server/origin';
import { InvalidBody, requestJson } from '@/lib/server/request-body';
import { readHistory, readStoredMap, restoreSnapshot, writeStoredMap } from '@/lib/sync/server/store';

/** One account's map, as the MCP tools see it. Assistant changes are saved as versions from 'assistant'. */
export const storeFor = (userId: string): MapStore => ({
  load: () => readStoredMap(userId),
  save: (doc, baseVersion) => writeStoredMap(userId, doc, baseVersion, { source: 'assistant' }),
  history: () => readHistory(userId),
  restore: (seq) => restoreSnapshot(userId, seq),
});

/**
 * Answers one MCP POST (Streamable HTTP, stateless, JSON answers, batches of up to 10) against a store.
 * Bodies are capped at 128 KB.
 * Notifications get 202 with no body.
 */
export async function serveMcp(request: Request, store: MapStore): Promise<Response> {
  let body: unknown;
  try {
    body = await requestJson(request, 128 * 1024);
  } catch (error) {
    const status = error instanceof InvalidBody ? error.status : 400;
    return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Invalid request body' } }, { status });
  }
  // Links back to the app use the configured address, never one taken from request headers.
  const toolCtx = { now: new Date(), mapUrl: `${siteOrigin()}/map` };
  const messages = Array.isArray(body) ? body : [body];
  if (!messages.length || messages.length > 10) {
    return Response.json(
      { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Batch must contain between 1 and 10 messages' } },
      { status: 400 },
    );
  }
  // One at a time, so a batch of writes applies in order and can't race itself.
  const answers = [];
  for (const message of messages) {
    const answer = await handleMessage(message, store, toolCtx);
    if (answer) answers.push(answer);
  }
  if (!answers.length) return new Response(null, { status: 202 });
  return Response.json(Array.isArray(body) ? answers : answers[0]);
}
