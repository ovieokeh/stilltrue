import { cimd } from '@better-auth/cimd';
import { fetchClientMetadataResource } from '@better-auth/cimd/node';
import { mcp } from '@better-auth/mcp';
import { passkey } from '@better-auth/passkey';
import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { nextCookies } from 'better-auth/next-js';
import { emailOTP, jwt } from 'better-auth/plugins';
import { getDb } from '@/lib/server/db';
import { mailConfigured, sendMail } from '@/lib/server/mail';
import { codeHash, pruneVerification } from './verification';

/**
 * Accounts, with Better Auth: sign in with a 6-digit code sent by email, then optionally with a passkey.
 * A code rather than a link, because an installed web app on iPhone keeps its own storage: a link in an
 * email opens the browser instead, so it could never sign the installed app in.
 * Settings: BETTER_AUTH_SECRET (required in production) and BETTER_AUTH_URL (the site's address,
 * e.g. https://stilltrue.k3olabs.com), plus the SMTP settings for sending codes.
 */

const CODE_MINUTES = 10;

const siteUrl = () => new URL(process.env.BETTER_AUTH_URL || 'http://localhost:3000');

/** The MCP server's address, which assistants connect to. Access tokens are issued for it alone. */
export const mcpResource = () => `${siteUrl().origin}/api/mcp`;

function buildAuth() {
  const base = siteUrl();
  // Keys the stored sign-in codes. Production requires BETTER_AUTH_SECRET; development can use any value.
  const secret = process.env.BETTER_AUTH_SECRET || (process.env.NODE_ENV !== 'production' ? 'stilltrue-development-only' : '');
  return betterAuth({
    appName: 'StillTrue',
    baseURL: base.origin,
    secret: process.env.BETTER_AUTH_SECRET,
    database: getDb(),
    disabledPaths: ['/token'],
    // Stay signed in for 60 days; each visit after a day pushes that out.
    session: { expiresIn: 60 * 60 * 24 * 60, updateAge: 60 * 60 * 24 },
    plugins: [
      emailOTP({
        expiresIn: CODE_MINUTES * 60,
        allowedAttempts: 5,
        storeOTP: { hash: async (otp) => codeHash(secret, otp) },
        sendVerificationOTP: async ({ email, otp }) => {
          if (!mailConfigured()) {
            // Local development without mail: print the code instead.
            if (process.env.NODE_ENV !== 'production') return console.log(`[auth] sign-in code for ${email}: ${otp}`);
            throw new Error('Email isn’t set up on this server, so sign-in codes can’t be sent.');
          }
          // The code is in the subject too, so it shows in the notification and iOS can offer it as you type.
          await sendMail({
            to: email,
            subject: `${otp} is your StillTrue code`,
            text:
              `Your StillTrue sign-in code is ${otp}\n\n` +
              `Enter it in StillTrue to sign in. It expires in ${CODE_MINUTES} minutes. ` +
              `If you didn’t ask for it, you can ignore this email.\n`,
          });
        },
      }),
      passkey({ rpName: 'StillTrue', rpID: base.hostname, origin: base.origin }),
      // Assistants (ChatGPT, Claude) sign in with OAuth. The JWT plugin signs their access tokens; its own
      // session-token route and header are off, since nothing here uses them.
      jwt({ disableSettingJwtHeader: true }),
      mcp({
        resource: mcpResource(),
        loginPage: '/connect',
        consentPage: '/connect/allow',
        scopes: ['openid', 'profile', 'email', 'offline_access'],
        // Assistants register themselves: by a Client ID Metadata Document (cimd, below) when they
        // support it, otherwise by open dynamic registration. Either way, nothing happens until the
        // person signs in and allows it on the consent page.
        allowDynamicClientRegistration: true,
        allowUnauthenticatedClientRegistration: true,
        clientRegistrationDefaultApplicationType: 'infer',
      }),
      cimd({ fetchClientMetadataResource, metadataProfile: 'mcp-2026-07-28' }),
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
  ready ??= getMigrations(auth.options)
    .then(({ runMigrations }) => runMigrations())
    .then(() => pruneVerification(getDb()));
  await ready;
  return auth;
}

/** The signed-in user's id for a request, or null. */
export async function userIdFor(request: Request): Promise<string | null> {
  const session = await (await getAuth()).api.getSession({ headers: request.headers });
  return session?.user.id ?? null;
}
