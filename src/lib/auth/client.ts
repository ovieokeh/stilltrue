'use client';

import { oauthProviderClient } from '@better-auth/oauth-provider/client';
import { passkeyClient } from '@better-auth/passkey/client';
import { emailOTPClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import { announceBrowserSessionChange } from '@/lib/workspace/session';
import { EXPECTED_ACCOUNT } from './account';

/**
 * Sign-in from the browser: emailed codes and passkeys. Talks to /api/auth on this site.
 * oauthProviderClient carries an assistant's sign-in request (the signed query on /connect) through
 * sign-in, so it continues to the consent page afterwards. Elsewhere it does nothing.
 */
export const authClient = createAuthClient({ plugins: [emailOTPClient(), passkeyClient(), oauthProviderClient()] });

export async function signOutAccount(userId: string, signal?: AbortSignal): Promise<string | null> {
  try {
    const result = await authClient.signOut({ fetchOptions: { headers: { [EXPECTED_ACCOUNT]: userId }, signal } });
    if (!result.error || result.error.status === 401 || result.error.status === 409) announceBrowserSessionChange();
    return result.error ? 'The account changed or sign-out failed. Check the current account and try again.' : null;
  } catch {
    return 'Couldn’t sign out. Check your connection and try again.';
  }
}

/** Whether this browser can use passkeys at all. */
export const passkeysSupported = () => typeof window !== 'undefined' && 'PublicKeyCredential' in window;
