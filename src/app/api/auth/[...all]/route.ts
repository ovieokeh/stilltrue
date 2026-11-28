import { toNextJsHandler } from 'better-auth/next-js';
import { getAuth, mcpResource } from '@/lib/auth/server';
import { withDefaultResource } from '@/lib/auth/resource';

/** Better Auth's endpoints: sign-in codes, passkeys, sessions, and OAuth for assistants (/api/auth/oauth2/…). */
export async function GET(request: Request) {
  return toNextJsHandler(await getAuth()).GET(await withDefaultResource(request, mcpResource()));
}

export async function POST(request: Request) {
  return toNextJsHandler(await getAuth()).POST(await withDefaultResource(request, mcpResource()));
}
