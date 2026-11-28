import { getDb } from './db';

/**
 * Assistants connected to an account with OAuth. A connection is the consent the person gave on
 * /connect/allow, plus the tokens issued under it. Tables are Better Auth's (oauth-provider plugin).
 */

export interface Connection {
  clientId: string;
  /** What the assistant calls itself when it registers, e.g. "ChatGPT". Self-asserted. */
  name: string;
  /** The host its sign-in returns to, e.g. chatgpt.com: the part that can't be faked. */
  host: string;
  connectedAt: string;
  /** When it last refreshed its access (about hourly while in use; access tokens themselves aren't stored). */
  lastActiveAt: string | null;
}

/** Whether this account still allows this assistant. Checked on every MCP request. */
export function isConnected(userId: string, clientId: string): boolean {
  try {
    return !!getDb()
      .prepare('SELECT 1 FROM "oauthConsent" c JOIN "user" u ON u.id = c."userId" WHERE c."userId" = ? AND c."clientId" = ?')
      .get(userId, clientId);
  } catch {
    return false; // The tables don't exist until auth first runs.
  }
}

interface ConnectionRow {
  clientId: string;
  name: string | null;
  redirectUris: string;
  connectedAt: string | number;
  lastActiveAt: string | number | null;
}

const iso = (value: string | number | null) => (value === null ? null : new Date(value).toISOString());

/** Reads the first redirect URI's host from Better Auth's stored list (JSON or comma-separated). */
function hostOf(redirectUris: string): string {
  let first = redirectUris;
  try {
    const parsed: unknown = JSON.parse(redirectUris);
    if (Array.isArray(parsed) && typeof parsed[0] === 'string') first = parsed[0];
  } catch {
    first = redirectUris.split(',')[0];
  }
  try {
    return new URL(first.trim()).host;
  } catch {
    return '';
  }
}

export function listConnections(userId: string): Connection[] {
  try {
    const rows = getDb()
      .prepare(
        `SELECT c."clientId" AS clientId, cl.name AS name, cl."redirectUris" AS redirectUris, c."createdAt" AS connectedAt,
           (SELECT max(t."createdAt") FROM "oauthRefreshToken" t WHERE t."userId" = c."userId" AND t."clientId" = c."clientId") AS lastActiveAt
         FROM "oauthConsent" c JOIN "oauthClient" cl ON cl."clientId" = c."clientId"
         WHERE c."userId" = ? ORDER BY c."createdAt" DESC`,
      )
      .all(userId) as ConnectionRow[];
    return rows.map((row) => ({
      clientId: row.clientId,
      name: row.name?.trim() || 'An assistant',
      host: hostOf(row.redirectUris),
      connectedAt: iso(row.connectedAt)!,
      lastActiveAt: iso(row.lastActiveAt),
    }));
  } catch {
    return [];
  }
}

/** Ends a connection: the consent and every token issued under it. Returns whether there was one. */
export function disconnect(userId: string, clientId: string): boolean {
  const db = getDb();
  return db.transaction(() => {
    const removed = db.prepare('DELETE FROM "oauthConsent" WHERE "userId" = ? AND "clientId" = ?').run(userId, clientId).changes;
    for (const table of ['oauthRefreshToken', 'oauthAccessToken']) {
      db.prepare(`DELETE FROM "${table}" WHERE "userId" = ? AND "clientId" = ?`).run(userId, clientId);
    }
    return removed > 0;
  }).immediate();
}

/** What the consent page shows about an assistant asking to connect, or null if it isn't registered. */
export function clientSummary(clientId: string): { name: string; host: string } | null {
  try {
    const row = getDb().prepare('SELECT name, "redirectUris" FROM "oauthClient" WHERE "clientId" = ? AND coalesce(disabled, 0) = 0').get(clientId) as
      | { name: string | null; redirectUris: string }
      | undefined;
    return row ? { name: row.name?.trim() || 'An assistant', host: hostOf(row.redirectUris) } : null;
  } catch {
    return null;
  }
}
