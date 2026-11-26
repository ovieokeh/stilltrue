/**
 * Keeping the map safe. It lives only in this browser, so:
 * - ask the browser not to clear it under normal cleanup, and
 * - remember when it was last backed up (exported), to nudge when that was long ago.
 */

const LAST_BACKUP_KEY = 'stilltrue:lastBackup';
const DAY_MS = 24 * 60 * 60 * 1000;

/** A backup older than this, or none at all, earns a nudge. */
export const BACKUP_EVERY_DAYS = 7;

export function lastBackup(): Date | null {
  try {
    const raw = localStorage.getItem(LAST_BACKUP_KEY);
    const date = raw ? new Date(raw) : null;
    return date && !Number.isNaN(date.getTime()) ? date : null;
  } catch {
    return null;
  }
}

export function markBackedUp(at: Date = new Date()): void {
  try {
    localStorage.setItem(LAST_BACKUP_KEY, at.toISOString());
  } catch {
    // Storage unavailable: the nudge just shows again later.
  }
}

/** Whole calendar days between two dates, in local time. */
function daysBetween(from: Date, to: Date): number {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime();
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate()).getTime();
  return Math.round((end - start) / DAY_MS);
}

/** Short text for the menu, e.g. "Last: 3 days ago" or "Not yet". */
export function backupHint(last: Date | null, now: Date = new Date()): string {
  if (!last) return 'Not yet';
  const days = daysBetween(last, now);
  if (days <= 0) return 'Last: today';
  if (days === 1) return 'Last: yesterday';
  return `Last: ${days} days ago`;
}

export function needsBackup(last: Date | null, now: Date = new Date()): boolean {
  return !last || daysBetween(last, now) >= BACKUP_EVERY_DAYS;
}

/**
 * Asks the browser to keep this site's data under normal cleanup. Harmless if refused.
 * Skipped in Firefox, which asks the person with a prompt, and only clears data when the disk is full anyway.
 */
export async function keepStorage(): Promise<void> {
  try {
    const storage = navigator.storage;
    if (!storage?.persist || /firefox/i.test(navigator.userAgent)) return;
    if (await storage.persisted()) return;
    await storage.persist();
  } catch {
    // Not supported here.
  }
}
