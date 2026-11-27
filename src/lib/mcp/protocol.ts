import { mapReducer } from '../map/reducer';
import type { MapDoc } from '../map/types';
import { INSTRUCTIONS } from './method';
import { callTool, TOOLS, type ToolContext } from './tools';
import { isWriteTool, planWrite, WRITE_TOOLS } from './write';

/** Where the map lives. `save` only succeeds on top of `baseVersion` (see sync/server/store.ts). */
export interface MapStore {
  load(): Promise<{ doc: MapDoc; version: number } | null>;
  save(doc: MapDoc, baseVersion: number): Promise<{ ok: boolean }>;
}

/**
 * A small, stateless MCP server over Streamable HTTP: each POST carries JSON-RPC, each answer is plain JSON.
 * Tools only (no resources, prompts or server-sent events), which is all StillTrue needs.
 * Read tools answer from the stored map; write tools change it with the app's own reducer and save it.
 * See https://modelcontextprotocol.io/specification
 */

const SUPPORTED_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const SERVER_INFO = { name: 'stilltrue', title: 'StillTrue', version: '0.1.0' };

interface RpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

type RpcResponse =
  | { jsonrpc: '2.0'; id: string | number | null; result: unknown }
  | { jsonrpc: '2.0'; id: string | number | null; error: { code: number; message: string } };

const ok = (id: RpcRequest['id'], result: unknown): RpcResponse => ({ jsonrpc: '2.0', id: id ?? null, result });
const err = (id: RpcRequest['id'], code: number, message: string): RpcResponse => ({
  jsonrpc: '2.0',
  id: id ?? null,
  error: { code, message },
});

const isRequest = (value: unknown): value is RpcRequest =>
  !!value && typeof value === 'object' && (value as RpcRequest).jsonrpc === '2.0' && typeof (value as RpcRequest).method === 'string';

const NOT_SYNCED = 'Their map hasn’t been synced to StillTrue yet. Ask them to open StillTrue and connect an assistant from the ⋯ menu.';

/** Applies a write tool and saves. If the map changed meanwhile (the app synced), tries once more on the new copy. */
async function runWrite(name: string, args: Record<string, unknown>, store: MapStore, now: Date) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const stored = await store.load();
    if (!stored) return { text: NOT_SYNCED, isError: true };
    const plan = planWrite(name, args, stored.doc, now);
    if ('error' in plan) return { text: plan.error, isError: true };
    const next = mapReducer(stored.doc, plan.action);
    if (next === stored.doc) return { text: 'Nothing changed: that may already be saved.', isError: true };
    if ((await store.save(next, stored.version)).ok) {
      return { text: `${plan.saved} It shows in StillTrue the next time the app opens or comes back into view.`, isError: false };
    }
  }
  return { text: 'The map was changing at the same moment. Please try again.', isError: true };
}

/** Answers one JSON-RPC message. Returns null for notifications, which get no answer. */
export async function handleMessage(message: unknown, store: MapStore, ctx: ToolContext): Promise<RpcResponse | null> {
  if (!isRequest(message)) return err(null, -32600, 'Invalid request');
  const { id, method, params = {} } = message;
  if (id === undefined) return null;

  switch (method) {
    case 'initialize': {
      const asked = typeof params.protocolVersion === 'string' ? params.protocolVersion : '';
      return ok(id, {
        protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : SUPPORTED_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping':
      return ok(id, {});
    case 'tools/list':
      return ok(id, {
        tools: [
          ...TOOLS.map((tool) => ({
            ...tool,
            annotations: { title: tool.title, readOnlyHint: true, destructiveHint: false, openWorldHint: false },
          })),
          ...WRITE_TOOLS.map((tool) => ({
            ...tool,
            annotations: { title: tool.title, readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
          })),
        ],
      });
    case 'tools/call': {
      const name = typeof params.name === 'string' ? params.name : '';
      const args = params.arguments && typeof params.arguments === 'object' ? (params.arguments as Record<string, unknown>) : {};
      const { text, isError } = isWriteTool(name)
        ? await runWrite(name, args, store, ctx.now)
        : callTool(name, args, (await store.load())?.doc ?? null, ctx);
      return ok(id, { content: [{ type: 'text', text }], isError });
    }
    case 'resources/list':
      return ok(id, { resources: [] });
    case 'resources/templates/list':
      return ok(id, { resourceTemplates: [] });
    case 'prompts/list':
      return ok(id, { prompts: [] });
    default:
      return err(id, -32601, `Method not found: ${method}`);
  }
}
