import { createHmac, timingSafeEqual } from 'node:crypto';
import { dueItems, isTimeZone, localDate, localHour, nudgeEmail } from '@/lib/nudges/due';
import { readStoredMap } from '@/lib/sync/server/store';
import { getDb } from './db';
import { mailConfigured, sendMail } from './mail';

/**
 * Email nudges: an email when a weekly check-in or a planned test is due. Opt-in, per account.
 *
 * Once an hour the job looks at each account that turned them on. It emails what has newly come due,
 * at most once a day, between 9:00 and 20:00 in the person's time zone. Each due item is emailed only
 * once. Every email has a one-click way to turn them off.
 */

const SEND_FROM_HOUR = 9;
const SEND_UNTIL_HOUR = 20;
const CHECK_EVERY_MS = 60 * 60 * 1000;

export interface NudgeSettings {
  enabled: boolean;
  timeZone: string;
}

interface SettingsRow {
  user_id: string;
  enabled: number;
  time_zone: string;
  sent: string;
  last_sent_on: string | null;
}

export function getNudgeSettings(userId: string): NudgeSettings {
  const row = getDb().prepare('SELECT enabled, time_zone FROM nudge_settings WHERE user_id = ?').get(userId) as
    | Pick<SettingsRow, 'enabled' | 'time_zone'>
    | undefined;
  return { enabled: !!row?.enabled, timeZone: row?.time_zone ?? 'UTC' };
}

export function setNudgeSettings(userId: string, settings: NudgeSettings) {
  const timeZone = isTimeZone(settings.timeZone) ? settings.timeZone : 'UTC';
  getDb()
    .prepare(
      `INSERT INTO nudge_settings (user_id, enabled, time_zone, sent, last_sent_on) VALUES (?, ?, ?, '[]', NULL)
       ON CONFLICT(user_id) DO UPDATE SET enabled = excluded.enabled, time_zone = excluded.time_zone`,
    )
    .run(userId, settings.enabled ? 1 : 0, timeZone);
}

// ——— Turning them off from an email, without signing in ———

const secret = () => process.env.BETTER_AUTH_SECRET || 'stilltrue-development-only';
const tokenFor = (userId: string) => createHmac('sha256', secret()).update(`nudges-off:${userId}`).digest('base64url');
const siteUrl = () => new URL(process.env.BETTER_AUTH_URL || 'http://localhost:3000').origin;

/** The link in every email. It names the account and proves the email came from here. */
export const offUrl = (userId: string) =>
  `${siteUrl()}/nudges/off?u=${encodeURIComponent(userId)}&t=${encodeURIComponent(tokenFor(userId))}`;

/** Turns nudges off when the link's token is right. Returns whether it was. */
export function turnOffWithToken(userId: string, token: string): boolean {
  const expected = Buffer.from(tokenFor(userId));
  const given = Buffer.from(token);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false;
  getDb().prepare('UPDATE nudge_settings SET enabled = 0 WHERE user_id = ?').run(userId);
  return true;
}

// ——— The hourly job ———

type Send = (message: { to: string; subject: string; text: string; headers?: Record<string, string> }) => Promise<void>;

/** One pass over every account with nudges on. Returns how many emails were sent. */
export async function runNudges(now = new Date(), send: Send = sendMail): Promise<number> {
  const rows = getDb()
    .prepare(
      `SELECT n.user_id, n.enabled, n.time_zone, n.sent, n.last_sent_on, u.email FROM nudge_settings n
       JOIN "user" u ON u.id = n.user_id WHERE n.enabled = 1`,
    )
    .all() as (SettingsRow & { email: string })[];
  let sentCount = 0;
  for (const row of rows) {
    try {
      const today = localDate(now, row.time_zone);
      const hour = localHour(now, row.time_zone);
      if (row.last_sent_on === today || hour < SEND_FROM_HOUR || hour >= SEND_UNTIL_HOUR) continue;
      const stored = await readStoredMap(row.user_id);
      if (!stored) continue;
      const due = dueItems(stored.doc, now, row.time_zone);
      const alreadySent = new Set(JSON.parse(row.sent) as string[]);
      const fresh = due.filter((item) => !alreadySent.has(item.key));
      // Forget items that aren't due any more, so the list stays small.
      const stillDue = due.map((item) => item.key);
      if (!fresh.length) {
        getDb().prepare('UPDATE nudge_settings SET sent = ? WHERE user_id = ?').run(JSON.stringify(stillDue), row.user_id);
        continue;
      }
      const off = offUrl(row.user_id);
      const email = nudgeEmail(fresh, `${siteUrl()}/map`, off);
      await send({
        to: row.email,
        ...email,
        headers: { 'List-Unsubscribe': `<${off.replace('/nudges/off', '/api/nudges/off')}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
      });
      getDb()
        .prepare('UPDATE nudge_settings SET sent = ?, last_sent_on = ? WHERE user_id = ?')
        .run(JSON.stringify(stillDue), today, row.user_id);
      sentCount += 1;
    } catch (error) {
      console.error('[nudges] couldn’t nudge an account:', error);
    }
  }
  return sentCount;
}

let started = false;

/** Starts the hourly job. Without mail settings there's nothing to send with, so it doesn't start. */
export function startNudges() {
  if (started) return;
  started = true;
  if (!mailConfigured()) {
    console.log('[nudges] mail isn’t set up, so email nudges are off');
    return;
  }
  const run = () =>
    runNudges()
      .then((count) => count && console.log(`[nudges] sent ${count}`))
      .catch((error) => console.error('[nudges] failed:', error));
  setTimeout(run, 2 * 60 * 1000).unref();
  setInterval(run, CHECK_EVERY_MS).unref();
}
