import { existsSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { diffMaps } from '@/lib/map/diff';
import { cleanMap, isMapDoc } from '@/lib/map/storage';
import type { MapDoc } from '@/lib/map/types';
import { purgeAccount, recordAccountDeletion } from '@/lib/server/account-deletions';
import { getDb } from '@/lib/server/db';
import { openFor, sealFor } from '@/lib/server/encryption';
import { dataDir } from '@/lib/server/paths';

/**
 * Each account's map and its history, in SQLite (see lib/server/db.ts).
 * Every write is a version, checked against the version the writer last saw, and kept in the history
 * with who made it and what changed. App edits close together merge into one entry.
 */

export interface StoredMap {
  doc: MapDoc;
  /** Goes up by one with each write. 0 means nothing is stored yet. */
  version: number;
  updatedAt: string;
}

/** Who made a change. */
export type ChangeSource = 'app' | 'assistant' | 'restore';

/** One snapshot in a map's history. */
export interface HistoryEntry {
  /** 1, 2, 3… in order. */
  seq: number;
  /** The map version this snapshot is. */
  version: number;
  at: string;
  source: ChangeSource;
  /** What changed since the entry before, in plain words. */
  summary: string[];
  cards: number;
}

/** App edits within this long of the last app entry merge into it. */
const SESSION_MS = 10 * 60 * 1000;

export type WriteResult =
  | { ok: true; stored: StoredMap }
  | { ok: false; current: StoredMap | null }
  | { ok: false; accountMissing: true };

interface MapRow {
  doc: string;
  version: number;
  updated_at: string;
}
interface HistoryRow {
  seq: number;
  version: number;
  at: string;
  source: ChangeSource;
  summary: string;
  cards: number;
}

const parseDoc = (text: string): MapDoc | null => {
  try {
    const parsed: unknown = JSON.parse(text);
    return isMapDoc(parsed) ? cleanMap(parsed) : null;
  } catch {
    return null;
  }
};

// Map content is encrypted at rest (lib/server/encryption.ts). Opening throws rather than returning
// nothing when a value can't be decrypted, so a key problem can never look like an empty account.
const sealDoc = (userId: string, doc: MapDoc) => sealFor(getDb(), userId, 'doc', JSON.stringify(doc));
const openDoc = (userId: string, stored: string) => parseDoc(openFor(getDb(), userId, 'doc', stored));
const sealSummary = (userId: string, lines: string[]) => sealFor(getDb(), userId, 'summary', JSON.stringify(lines));
const openSummary = (userId: string, stored: string) => JSON.parse(openFor(getDb(), userId, 'summary', stored)) as string[];

function readRow(userId: string): StoredMap | null {
  const row = getDb().prepare('SELECT doc, version, updated_at FROM map WHERE user_id = ?').get(userId) as MapRow | undefined;
  const doc = row ? openDoc(userId, row.doc) : null;
  return row && doc ? { doc, version: row.version, updatedAt: row.updated_at } : null;
}

function snapshotDoc(userId: string, seq: number): MapDoc | null {
  const row = getDb().prepare('SELECT doc FROM map_history WHERE user_id = ? AND seq = ?').get(userId, seq) as
    | { doc: string }
    | undefined;
  return row ? openDoc(userId, row.doc) : null;
}

export async function readStoredMap(userId: string): Promise<StoredMap | null> {
  const stored = readRow(userId);
  if (stored || !isOwner(userId)) return stored;
  importLegacy(userId);
  return readRow(userId);
}

export async function readHistory(userId: string): Promise<HistoryEntry[]> {
  const rows = getDb()
    .prepare('SELECT seq, version, at, source, summary, cards FROM map_history WHERE user_id = ? ORDER BY seq')
    .all(userId) as HistoryRow[];
  return rows.map((row) => ({ ...row, summary: openSummary(userId, row.summary) }));
}

export async function readSnapshot(userId: string, seq: number): Promise<MapDoc | null> {
  return snapshotDoc(userId, seq);
}

/** Adds the new version to the history, or folds it into the current app session. Runs inside the write. */
function recordHistory(userId: string, before: StoredMap | null, stored: StoredMap, source: ChangeSource, summary?: string[]) {
  const db = getDb();
  const insert = db.prepare(
    'INSERT OR REPLACE INTO map_history (user_id, seq, version, at, source, summary, cards, doc) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  );
  let last = db
    .prepare('SELECT seq, version, at, source, summary, cards FROM map_history WHERE user_id = ? ORDER BY seq DESC LIMIT 1')
    .get(userId) as HistoryRow | undefined;
  // History that starts after the map existed keeps the map as it was, so it can be restored.
  if (!last && before) {
    const first = sealSummary(userId, ['The map as it was when history began']);
    insert.run(userId, 1, before.version, before.updatedAt, 'app', first, before.doc.cards.length, sealDoc(userId, before.doc));
    last = { seq: 1, version: before.version, at: before.updatedAt, source: 'app', summary: first, cards: before.doc.cards.length };
  }
  const merge =
    !!last && source === 'app' && last.source === 'app' && last.seq > 1 && Date.parse(stored.updatedAt) - Date.parse(last.at) < SESSION_MS;
  const baseDoc = last ? snapshotDoc(userId, merge ? last.seq - 1 : last.seq) : null;
  const lines = summary ?? diffMaps(baseDoc, stored.doc).lines;
  if (!lines.length && !merge) return;
  const seq = merge && last ? last.seq : (last?.seq ?? 0) + 1;
  insert.run(
    userId,
    seq,
    stored.version,
    stored.updatedAt,
    source,
    sealSummary(userId, lines.length ? lines : ['Edits that cancelled out']),
    stored.doc.cards.length,
    sealDoc(userId, stored.doc),
  );
}

/**
 * Saves the map if `baseVersion` is the version stored now, so a stale copy can't overwrite a newer one,
 * and records it in the history. One transaction, so writes can't interleave.
 */
export async function writeStoredMap(
  userId: string,
  doc: MapDoc,
  baseVersion: number,
  meta: { source: ChangeSource; summary?: string[] } = { source: 'app' },
): Promise<WriteResult> {
  const db = getDb();
  return db.transaction((): WriteResult => {
    if (!db.prepare('SELECT 1 FROM "user" WHERE id = ?').get(userId)) return { ok: false, accountMissing: true };
    const current = readRow(userId);
    if ((current?.version ?? 0) !== baseVersion) return { ok: false, current };
    const stored: StoredMap = { doc: cleanMap(doc), version: baseVersion + 1, updatedAt: new Date().toISOString() };
    db.prepare(
      `INSERT INTO map (user_id, doc, version, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET doc = excluded.doc, version = excluded.version, updated_at = excluded.updated_at`,
    ).run(userId, sealDoc(userId, stored.doc), stored.version, stored.updatedAt);
    recordHistory(userId, current, stored, meta.source, meta.summary);
    return { ok: true, stored };
  }).immediate();
}

/** Puts an earlier version back as the newest one. Nothing is lost: the restore is itself a version. */
export async function restoreSnapshot(userId: string, seq: number): Promise<WriteResult | null> {
  const doc = snapshotDoc(userId, seq);
  const entry = (await readHistory(userId)).find((e) => e.seq === seq);
  if (!doc || !entry) return null;
  const current = readRow(userId);
  const when = new Date(entry.at).toISOString().slice(0, 16).replace('T', ' ');
  return writeStoredMap(userId, doc, current?.version ?? 0, {
    source: 'restore',
    summary: [`Restored the map to #${seq} (${when} UTC)`, ...diffMaps(current?.doc ?? null, doc).lines],
  });
}

/** Records the deletion before purging the live account so recovery can finish an interrupted deletion. */
export function deleteAccount(userId: string) {
  const db = getDb();
  db.transaction(() => {
    if (!db.prepare('SELECT 1 FROM "user" WHERE id = ?').get(userId)) return;
    const legacyOwner = db.prepare('SELECT user_id FROM legacy_map_owner WHERE slot = 1').get() as { user_id: string } | undefined;
    // Imports made before ownership was recorded belong to the configured owner.
    const deletion = recordAccountDeletion(userId, (legacyOwner?.user_id ?? ownerUserId()) === userId);
    purgeAccount(db, deletion);
  }).immediate();
}

// ——— The owner, and the map from before accounts ———

/** The account that inherits the map synced before accounts existed (STILLTRUE_OWNER_EMAIL). */
function ownerUserId(): string | null {
  const email = (process.env.STILLTRUE_OWNER_EMAIL ?? '').trim().toLowerCase();
  if (!email) return null;
  try {
    const row = getDb().prepare('SELECT id FROM user WHERE lower(email) = ?').get(email) as { id: string } | undefined;
    return row?.id ?? null;
  } catch {
    return null; // The accounts tables don't exist until auth first runs.
  }
}

const isOwner = (userId: string) => ownerUserId() === userId;

/** Moves the pre-accounts map (map.json and history/ in the data folder) into the owner's account, once. */
function importLegacy(userId: string) {
  const file = join(/* turbopackIgnore: true */ dataDir(), 'map.json');
  if (!existsSync(file)) return;
  try {
    const legacy = JSON.parse(readFileSync(file, 'utf8')) as Partial<StoredMap>;
    const doc = isMapDoc(legacy.doc) ? cleanMap(legacy.doc) : null;
    if (!doc || typeof legacy.version !== 'number') return;
    const historyDir = join(/* turbopackIgnore: true */ dataDir(), 'history');
    const indexFile = join(historyDir, 'index.json');
    const index = existsSync(indexFile) ? (JSON.parse(readFileSync(indexFile, 'utf8')) as HistoryEntry[]) : [];
    const db = getDb();
    const imported = db.transaction(() => {
      if (!isOwner(userId)) return false;
      db.prepare('INSERT OR IGNORE INTO legacy_map_owner (slot, user_id) VALUES (1, ?)').run(userId);
      db.prepare('INSERT OR IGNORE INTO map (user_id, doc, version, updated_at) VALUES (?, ?, ?, ?)').run(
        userId,
        sealDoc(userId, doc),
        legacy.version,
        String(legacy.updatedAt ?? new Date().toISOString()),
      );
      const insert = db.prepare(
        'INSERT OR IGNORE INTO map_history (user_id, seq, version, at, source, summary, cards, doc) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      );
      for (const entry of index) {
        const snapshot = join(historyDir, `${entry.seq}.json`);
        if (!existsSync(snapshot)) continue;
        const snapshotMap = parseDoc(readFileSync(snapshot, 'utf8'));
        if (!snapshotMap) continue;
        insert.run(userId, entry.seq, entry.version, entry.at, entry.source, sealSummary(userId, entry.summary), entry.cards, sealDoc(userId, snapshotMap));
      }
      return true;
    }).immediate();
    if (!imported) return;
    // Keep the old files, renamed, in case anything needs checking.
    renameSync(file, join(/* turbopackIgnore: true */ dataDir(), 'map.imported.json'));
    if (existsSync(historyDir)) renameSync(historyDir, join(/* turbopackIgnore: true */ dataDir(), 'history.imported'));
    console.log(`[sync] moved the pre-accounts map and ${index.length} history entries into the owner's account`);
  } catch (error) {
    console.error('[sync] couldn’t move the pre-accounts map:', error);
  }
}
