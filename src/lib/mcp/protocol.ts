import type { MapDoc } from '../map/types';
import { INSTRUCTIONS } from './method';
import { callTool, TOOLS, type ToolContext } from './tools';

/**
 * A small, stateless MCP server over Streamable HTTP: each POST carries JSON-RPC, each answer is plain JSON.
 * Tools only (no resources, prompts or server-sent events), which is all StillTrue needs.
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

/**
 * Answers one JSON-RPC message. Returns null for notifications, which get no answer.
 * `loadDoc` is only called for tool calls.
 */
export async function handleMessage(
  message: unknown,
  loadDoc: () => Promise<MapDoc | null>,
  ctx: ToolContext,
): Promise<RpcResponse | null> {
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
        tools: TOOLS.map((tool) => ({
          ...tool,
          annotations: { title: tool.title, readOnlyHint: true, destructiveHint: false, openWorldHint: false },
        })),
      });
    case 'tools/call': {
      const name = typeof params.name === 'string' ? params.name : '';
      const args = params.arguments && typeof params.arguments === 'object' ? (params.arguments as Record<string, unknown>) : {};
      const { text, isError } = callTool(name, args, await loadDoc(), ctx);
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
