import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { recoverAccounts, restoreMarker } from './account-deletions';
import { forgetDataKeys, sealPlainRows } from './encryption';
import { dataDir } from './paths';

/**
 * The server's SQLite database (stilltrue.db in the data folder): accounts (tables made by Better Auth)
 * and each person's map and its history (tables made here).
 */
let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (db) return db;
  mkdirSync(dataDir(), { recursive: true });
  const restoring = existsSync(restoreMarker());
  const opened = new Database(join(/* turbopackIgnore: true */ dataDir(), 'stilltrue.db'), { fileMustExist: restoring });
  try {
    opened.pragma('busy_timeout = 5000');
    opened.pragma('journal_mode = WAL');
    // Deleted content is overwritten, not just marked free, so it doesn't linger in the file.
    opened.pragma('secure_delete = ON');
    opened.exec(`
      CREATE TABLE IF NOT EXISTS map (
        user_id TEXT PRIMARY KEY,
        doc TEXT NOT NULL,
        version INTEGER NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS map_history (
        user_id TEXT NOT NULL,
        seq INTEGER NOT NULL,
        version INTEGER NOT NULL,
        at TEXT NOT NULL,
        source TEXT NOT NULL,
        summary TEXT NOT NULL,
        cards INTEGER NOT NULL,
        doc TEXT NOT NULL,
        PRIMARY KEY (user_id, seq)
      );
      CREATE TABLE IF NOT EXISTS account_key (
        user_id TEXT PRIMARY KEY,
        key_id TEXT NOT NULL,
        wrapped TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS nudge_settings (
        user_id TEXT PRIMARY KEY,
        enabled INTEGER NOT NULL,
        time_zone TEXT NOT NULL,
        sent TEXT NOT NULL,
        last_sent_on TEXT
      );
      CREATE TABLE IF NOT EXISTS request_quota (
        id TEXT PRIMARY KEY,
        expires_at INTEGER NOT NULL,
        hits INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS request_quota_expiry ON request_quota (expires_at);
      CREATE TABLE IF NOT EXISTS legacy_map_owner (
        slot INTEGER PRIMARY KEY CHECK (slot = 1),
        user_id TEXT NOT NULL
      );
    `);
    recoverAccounts(opened, restoring);
    // Maps stored before encryption, or brought back by restoring an older backup.
    const sealed = sealPlainRows(opened);
    if (sealed) console.log(`[db] encrypted ${sealed} stored maps and history entries`);
    db = opened;
  } catch (error) {
    opened.close();
    throw error;
  }
  return db;
}

export function finishPendingRestore() {
  if (existsSync(restoreMarker())) getDb();
}

/** For tests: close and forget the connection, so the next call opens a fresh one. */
export function closeDb() {
  db?.close();
  db = null;
  forgetDataKeys();
}
