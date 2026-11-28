import { rmSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { forgetDataKeys } from './encryption';
import { dataDir } from './paths';

const deletionLogPath = () => join(/* turbopackIgnore: true */ dataDir(), 'account-deletions.db');
export const restoreMarker = () => join(/* turbopackIgnore: true */ dataDir(), 'restore-pending');

interface Deletion {
  userId: string;
  purgeLegacy: number;
}

/** Record the deletion outside the database that can be rolled back to an older snapshot. */
export function recordAccountDeletion(userId: string, purgeLegacy: boolean): Deletion {
  const log = new Database(deletionLogPath(), { fileMustExist: true });
  try {
    return log.prepare(`
      INSERT INTO deleted_account (userId, purgeLegacy) VALUES (?, ?)
      ON CONFLICT (userId) DO UPDATE SET purgeLegacy = max(deleted_account.purgeLegacy, excluded.purgeLegacy)
      RETURNING userId, purgeLegacy
    `).get(userId, Number(purgeLegacy)) as Deletion;
  } finally {
    log.close();
  }
}

/** Runs inside the main database's write transaction. Safe to repeat after an interrupted deletion. */
export function purgeAccount(db: Database.Database, { userId, purgeLegacy }: Deletion) {
  if (purgeLegacy) {
    for (const name of ['map.json', 'history', 'map.imported.json', 'history.imported']) {
      rmSync(join(/* turbopackIgnore: true */ dataDir(), name), { recursive: true, force: true });
    }
  }
  // The data key goes first: without it, any copy of this account's data that remains can't be read.
  if (hasTable(db, 'account_key')) db.prepare('DELETE FROM account_key WHERE user_id = ?').run(userId);
  forgetDataKeys(userId);
  if (hasTable(db, 'nudge_settings')) db.prepare('DELETE FROM nudge_settings WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM map_history WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM map WHERE user_id = ?').run(userId);
  // A snapshot taken before the first sign-in may have no Better Auth tables yet.
  for (const table of ['passkey', 'session', 'account', 'oauthConsent', 'oauthAccessToken', 'oauthRefreshToken', 'oauthClient']) {
    if (hasTable(db, table)) db.prepare(`DELETE FROM "${table}" WHERE "userId" = ?`).run(userId);
  }
  if (hasTable(db, 'user')) db.prepare('DELETE FROM "user" WHERE id = ?').run(userId);
}

function hasTable(db: Database.Database, name: string): boolean {
  return !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = ?").get(name);
}

/** Replay recorded deletions before use, and revoke all sessions when restoring a snapshot. */
export function recoverAccounts(db: Database.Database, restoring: boolean) {
  const log = new Database(deletionLogPath(), { fileMustExist: restoring, readonly: restoring });
  try {
    if (!restoring) {
      log.exec('CREATE TABLE IF NOT EXISTS deleted_account (userId TEXT PRIMARY KEY, purgeLegacy INTEGER NOT NULL)');
    }
    db.transaction(() => {
      for (const deletion of log.prepare('SELECT userId, purgeLegacy FROM deleted_account').all() as Deletion[]) {
        purgeAccount(db, deletion);
      }
      // A restored snapshot can hold sign-ins and assistant connections that were ended since it was
      // taken. Clear them all: people sign in again, and assistants are connected again.
      if (restoring) {
        for (const table of ['session', 'oauthConsent', 'oauthAccessToken', 'oauthRefreshToken']) {
          if (hasTable(db, table)) db.exec(`DELETE FROM "${table}"`);
        }
      }
    }).immediate();
  } finally {
    log.close();
  }
  if (restoring) rmSync(restoreMarker(), { force: true });
}
