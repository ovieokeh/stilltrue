import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { getDb } from './db';
import { dataDir } from './paths';

/**
 * Nightly copies of the database, in backups/ next to it: one file a day, the last 14 kept.
 * They guard against a bad write or a damaged database file. Operators access them on the data volume.
 */

export const KEEP_DAYS = 14;
const CHECK_EVERY_MS = 60 * 60 * 1000;
const FILE = /^stilltrue-(\d{4}-\d{2}-\d{2})\.db$/;
const PARTIAL = /^stilltrue-(\d{4}-\d{2}-\d{2})\.db(?:-[a-f0-9-]+)?\.partial$/;

export const backupDir = () => join(/* turbopackIgnore: true */ dataDir(), 'backups');
const day = (date: Date) => date.toISOString().slice(0, 10);

/** Today's copy, unless it exists already. Returns its path when one was made. */
export async function backupToday(now = new Date()): Promise<string | null> {
  const dir = backupDir();
  const target = join(/* turbopackIgnore: true */ dir, `stilltrue-${day(now)}.db`);
  mkdirSync(dir, { recursive: true });
  try {
    pruneBackups(now);
  } catch (error) {
    console.error('[backup] cleanup failed:', error);
  }
  if (existsSync(target)) return null;

  // Each run gets its own temporary file. Only finished copies get a backup filename.
  const partial = `${target}-${randomUUID()}.partial`;
  try {
    await getDb().backup(partial);
    renameSync(partial, target);
  } finally {
    rmSync(partial, { force: true });
  }
  return target;
}

/** Removes copies older than KEEP_DAYS. */
export function pruneBackups(now = new Date()) {
  const oldest = day(new Date(now.getTime() - (KEEP_DAYS - 1) * 24 * 60 * 60 * 1000));
  for (const name of readdirSync(backupDir())) {
    const match = FILE.exec(name) ?? PARTIAL.exec(name);
    if (match && match[1] < oldest) rmSync(join(/* turbopackIgnore: true */ backupDir(), name), { force: true });
  }
}

/** The backup files, newest first. */
export const listBackups = () =>
  readdirSync(backupDir())
    .filter((name) => FILE.test(name))
    .sort()
    .reverse();

let started = false;

/** Checks once an hour, so a server restarted at any time still makes the day's copy. */
export function startBackups() {
  if (started) return;
  started = true;
  const run = () =>
    backupToday()
      .then((path) => path && console.log(`[backup] saved ${path}`))
      .catch((error) => console.error('[backup] failed:', error));
  setTimeout(run, 60 * 1000).unref();
  setInterval(run, CHECK_EVERY_MS).unref();
}
