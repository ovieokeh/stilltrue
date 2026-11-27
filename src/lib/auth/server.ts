import { passkey } from '@better-auth/passkey';
import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { nextCookies } from 'better-auth/next-js';
import { magicLink } from 'better-auth/plugins';
import { getDb } from '@/lib/server/db';
import { mailConfigured, sendMail } from '@/lib/server/mail';

/**
 * Accounts, with Better Auth: sign in by an emailed link, then optionally with a passkey.
 * Settings: BETTER_AUTH_SECRET (required in production) and BETTER_AUTH_URL (the site's address,
 * e.g. https://stilltrue.k3olabs.com), plus the SMTP settings for sending links.
 */

const SIGN_IN_MINUTES = 15;

function buildAuth() {
  const base = new URL(process.env.BETTER_AUTH_URL || 'http://localhost:3000');
  return betterAuth({
    appName: 'StillTrue',
    baseURL: base.origin,
    secret: process.env.BETTER_AUTH_SECRET,
    database: getDb(),
    // Stay signed in for 60 days; each visit after a day pushes that out.
    session: { expiresIn: 60 * 60 * 24 * 60, updateAge: 60 * 60 * 24 },
    plugins: [
      magicLink({
        expiresIn: SIGN_IN_MINUTES * 60,
        sendMagicLink: async ({ email, url }) => {
          if (!mailConfigured()) {
            // Local development without mail: print the link instead.
            if (process.env.NODE_ENV !== 'production') return console.log(`[auth] sign-in link for ${email}: ${url}`);
            throw new Error('Email isn’t set up on this server, so sign-in links can’t be sent.');
          }
          await sendMail({
            to: email,
            subject: 'Your StillTrue sign-in link',
            text:
              `Tap the link to sign in to StillTrue:\n\n${url}\n\n` +
              `It works once and expires in ${SIGN_IN_MINUTES} minutes. If you didn’t ask for it, you can ignore this email.\n`,
          });
        },
      }),
      passkey({ rpName: 'StillTrue', rpID: base.hostname, origin: base.origin }),
      // Must stay last: sets cookies from server actions.
      nextCookies(),
    ],
  });
}

let auth: ReturnType<typeof buildAuth> | null = null;
let ready: Promise<void> | null = null;

/**
 * The auth instance, with its tables created on first use. Built lazily, so building the app
 * (which loads routes without the server's settings) doesn't need the secret or the database.
 */
export async function getAuth() {
  auth ??= buildAuth();
  ready ??= getMigrations(auth.options).then(({ runMigrations }) => runMigrations());
  await ready;
  return auth;
}

/** The signed-in user's id for a request, or null. */
export async function userIdFor(request: Request): Promise<string | null> {
  const session = await (await getAuth()).api.getSession({ headers: request.headers });
  return session?.user.id ?? null;
}
