import { toNextJsHandler } from 'better-auth/next-js';
import { normalizePathname } from '@better-auth/core/utils/url';
import { getAuth, mcpResource } from '@/lib/auth/server';
import { withDefaultResource } from '@/lib/auth/resource';
import { requireUser } from '@/lib/sync/server/http';

const accountMutations = new Set([
  '/sign-out', '/update-user', '/delete-user', '/change-email', '/change-password', '/set-password',
  '/revoke-session', '/revoke-sessions', '/revoke-other-sessions',
  '/passkey/verify-registration', '/passkey/delete-passkey', '/passkey/update-passkey', '/oauth2/consent',
]);

/** Better Auth's endpoints: sign-in codes, passkeys, sessions, and OAuth for assistants (/api/auth/oauth2/…). */
export async function GET(request: Request) {
  return toNextJsHandler(await getAuth()).GET(await withDefaultResource(request, mcpResource()));
}

export async function POST(request: Request) {
  const path = normalizePathname(request.url, '/api/auth');
  if (accountMutations.has(path)) {
    const user = await requireUser(request);
    if ('denied' in user) return user.denied;
  }
  return toNextJsHandler(await getAuth()).POST(await withDefaultResource(request, mcpResource()));
}
