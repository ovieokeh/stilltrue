import { createHmac } from 'node:crypto';
import type { Database } from 'better-sqlite3';

/**
 * Sign-in codes are stored as a keyed hash (HMAC with BETTER_AUTH_SECRET), not a plain hash.
 * A 6-digit code has only a million values, so a plain hash in a leaked database copy could be
 * reversed in moments. Without the server's secret, a keyed hash can't.
 */
export const codeHash = (secret: string, code: string) =>
  'hmac-v1.' + createHmac('sha256', secret).update('stilltrue:email-code:v1\0').update(code).digest('base64url');

/** Removes expired challenges, and codes stored the old way (people can ask for a fresh code). */
export function pruneVerification(db: Database, now = new Date()) {
  if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'verification'").get()) return;
  db.prepare(`
    DELETE FROM verification WHERE "expiresAt" <= ?
      OR (value NOT GLOB 'hmac-v1.*' AND (
        identifier GLOB 'sign-in-otp-*' OR identifier GLOB 'email-verification-otp-*'
        OR identifier GLOB 'forget-password-otp-*' OR identifier GLOB 'change-email-otp-*'
      ))
  `).run(now.toISOString());
}
