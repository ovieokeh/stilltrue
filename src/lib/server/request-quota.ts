import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { getDb } from './db';

/** Enable only after confirming the isolated proxy overwrites the entire header. */
export function clientNetwork(request: Request): string {
  const forwarded = process.env.STILLTRUE_TRUST_PROXY === '1' && request.headers.get('x-forwarded-for')?.trim();
  return forwarded && isIP(forwarded) ? forwarded : 'shared';
}

export type Bucket = [scope: string, subject: string, limit: number];

/** Fixed windows are shared by app processes using the same database. Raw identifiers are never stored. */
export function allowRequests(buckets: Bucket[], windowMs: number, now = Date.now()): boolean {
  const db = getDb();
  const expires = (Math.floor(now / windowMs) + 1) * windowMs;
  const secret = process.env.BETTER_AUTH_SECRET || 'stilltrue-local-quota';
  const keys = buckets.map(([scope, subject, limit]) => ({
    id: createHmac('sha256', secret).update(JSON.stringify([scope, subject, expires])).digest('base64url'),
    limit,
  }));
  return db.transaction(() => {
    db.prepare('DELETE FROM request_quota WHERE expires_at <= ?').run(now);
    const get = db.prepare('SELECT hits FROM request_quota WHERE id = ?');
    if (keys.some(({ id, limit }) => ((get.get(id) as { hits: number } | undefined)?.hits ?? 0) >= limit)) return false;
    const charge = db.prepare('INSERT INTO request_quota VALUES (?, ?, 1) ON CONFLICT(id) DO UPDATE SET hits = hits + 1');
    for (const { id } of keys) charge.run(id, expires);
    return true;
  }).immediate();
}

/**
 * A per-network bucket (when the real client address is known) plus a site-wide one. Without a trusted
 * proxy every visitor shares one "network", so only the site-wide limit applies.
 */
export function networkBuckets(request: Request, scope: string, perNetwork: number, total: number): Bucket[] {
  const network = clientNetwork(request);
  return network === 'shared'
    ? [[`${scope}-total`, 'global', total]]
    : [[`${scope}-network`, network, perNetwork], [`${scope}-total`, 'global', total]];
}
