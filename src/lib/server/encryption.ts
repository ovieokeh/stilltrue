import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { dataDir } from './paths';

/**
 * Encryption at rest, per account.
 *
 * 1. Each account has its own random 256-bit data key.
 * 2. Its map, every history snapshot and the change summaries are sealed with that key (AES-256-GCM).
 *    Each sealed value is bound to its account and field, so values can't be swapped between rows.
 * 3. Data keys are stored wrapped by the master key, STILLTRUE_ENCRYPTION_KEY (32 random bytes, base64),
 *    which lives only in the server's settings. A copy of the database or a backup is unreadable without it.
 *
 * The running server can still read maps: assistants and AI review need that.
 * To change the master key, set the new one as STILLTRUE_ENCRYPTION_KEY and the old one as
 * STILLTRUE_ENCRYPTION_KEY_PREVIOUS. Data keys are re-wrapped as they are used.
 */

const PREFIX = 'enc1:';
const ALGORITHM = 'aes-256-gcm';

interface MasterKey {
  key: Buffer;
  /** A short fingerprint, stored with each wrapped data key so the right master key can be picked. */
  id: string;
}

function parseKey(value: string, name: string): MasterKey {
  const key = Buffer.from(value.trim(), 'base64');
  if (key.length !== 32) throw new Error(`${name} must be 32 random bytes in base64 (openssl rand -base64 32).`);
  return { key, id: createHash('sha256').update(key).digest('hex').slice(0, 12) };
}

/** Local development without a key: one is made and kept in the data folder. Never in production. */
function devKey(): string {
  const file = join(/* turbopackIgnore: true */ dataDir(), 'dev-encryption.key');
  if (!existsSync(file)) {
    mkdirSync(dataDir(), { recursive: true });
    writeFileSync(file, randomBytes(32).toString('base64'), { mode: 0o600 });
  }
  return readFileSync(file, 'utf8');
}

let masters: { current: MasterKey; previous: MasterKey | null } | null = null;

function masterKeys() {
  if (masters) return masters;
  const configured = process.env.STILLTRUE_ENCRYPTION_KEY;
  if (!configured && process.env.NODE_ENV === 'production') {
    throw new Error('STILLTRUE_ENCRYPTION_KEY isn’t set. Maps are encrypted at rest and can’t be read or saved without it.');
  }
  const previous = process.env.STILLTRUE_ENCRYPTION_KEY_PREVIOUS;
  masters = {
    current: parseKey(configured || devKey(), 'STILLTRUE_ENCRYPTION_KEY'),
    previous: previous ? parseKey(previous, 'STILLTRUE_ENCRYPTION_KEY_PREVIOUS') : null,
  };
  return masters;
}

function seal(key: Buffer, plaintext: string, aad: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  cipher.setAAD(Buffer.from(aad));
  const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}

function unseal(key: Buffer, sealed: string, aad: string): string {
  const raw = Buffer.from(sealed.slice(PREFIX.length), 'base64');
  const decipher = createDecipheriv(ALGORITHM, key, raw.subarray(0, 12));
  decipher.setAAD(Buffer.from(aad));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
}

export const isSealed = (value: string) => value.startsWith(PREFIX);

// ——— Data keys ———

const cache = new Map<string, Buffer>();

/** Forget cached data keys (after an account is deleted, or when the database is closed). */
export function forgetDataKeys(userId?: string) {
  if (userId) cache.delete(userId);
  else cache.clear();
  if (!userId) masters = null;
}

interface KeyRow {
  key_id: string;
  wrapped: string;
}

/** The account's data key, made on first use. Throws if it was wrapped by a master key this server doesn't have. */
function dataKey(db: Database.Database, userId: string): Buffer {
  const cached = cache.get(userId);
  if (cached) return cached;
  const { current, previous } = masterKeys();
  const aad = `account-key:${userId}`;
  const row = db.prepare('SELECT key_id, wrapped FROM account_key WHERE user_id = ?').get(userId) as KeyRow | undefined;
  let key: Buffer;
  if (!row) {
    key = randomBytes(32);
    db.prepare('INSERT INTO account_key (user_id, key_id, wrapped, created_at) VALUES (?, ?, ?, ?)').run(
      userId,
      current.id,
      seal(current.key, key.toString('base64'), aad),
      new Date().toISOString(),
    );
  } else if (row.key_id === current.id) {
    key = Buffer.from(unseal(current.key, row.wrapped, aad), 'base64');
  } else if (previous && row.key_id === previous.id) {
    key = Buffer.from(unseal(previous.key, row.wrapped, aad), 'base64');
    db.prepare('UPDATE account_key SET key_id = ?, wrapped = ? WHERE user_id = ?').run(current.id, seal(current.key, key.toString('base64'), aad), userId);
  } else {
    throw new Error(`This account’s data key was made with a different STILLTRUE_ENCRYPTION_KEY (fingerprint ${row.key_id}).`);
  }
  cache.set(userId, key);
  return key;
}

// ——— Sealing account data ———

/** Seals a value for an account. `field` names what it is ("doc", "summary"); it must match when opening. */
export const sealFor = (db: Database.Database, userId: string, field: string, plaintext: string) =>
  seal(dataKey(db, userId), plaintext, `${userId}:${field}`);

/** Opens a sealed value. A value from before encryption is returned as it is. Throws if it was tampered with. */
export const openFor = (db: Database.Database, userId: string, field: string, stored: string) =>
  isSealed(stored) ? unseal(dataKey(db, userId), stored, `${userId}:${field}`) : stored;

/**
 * Seals every value still stored in plain text: maps and history from before encryption, or from a
 * restored older backup. Then rewrites the file, so the plain text doesn't linger in free pages or the
 * write-ahead log. Returns how many values were sealed.
 */
export function sealPlainRows(db: Database.Database): number {
  let sealed = 0;
  db.transaction(() => {
    const maps = db.prepare(`SELECT user_id, doc FROM map WHERE doc NOT LIKE '${PREFIX}%'`).all() as { user_id: string; doc: string }[];
    const updateMap = db.prepare('UPDATE map SET doc = ? WHERE user_id = ?');
    for (const row of maps) updateMap.run(sealFor(db, row.user_id, 'doc', row.doc), row.user_id);
    const entries = db
      .prepare(`SELECT user_id, seq, doc, summary FROM map_history WHERE doc NOT LIKE '${PREFIX}%' OR summary NOT LIKE '${PREFIX}%'`)
      .all() as { user_id: string; seq: number; doc: string; summary: string }[];
    const updateEntry = db.prepare('UPDATE map_history SET doc = ?, summary = ? WHERE user_id = ? AND seq = ?');
    for (const row of entries) {
      const doc = isSealed(row.doc) ? row.doc : sealFor(db, row.user_id, 'doc', row.doc);
      const summary = isSealed(row.summary) ? row.summary : sealFor(db, row.user_id, 'summary', row.summary);
      updateEntry.run(doc, summary, row.user_id, row.seq);
    }
    sealed = maps.length + entries.length;
  }).immediate();
  if (sealed) {
    db.pragma('wal_checkpoint(TRUNCATE)');
    db.exec('VACUUM');
    db.pragma('wal_checkpoint(TRUNCATE)');
  }
  return sealed;
}
