'use client';

import { oauthProviderClient } from '@better-auth/oauth-provider/client';
import { passkeyClient } from '@better-auth/passkey/client';
import { emailOTPClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

/**
 * Sign-in from the browser: emailed codes and passkeys. Talks to /api/auth on this site.
 * oauthProviderClient carries an assistant's sign-in request (the signed query on /connect) through
 * sign-in, so it continues to the consent page afterwards. Elsewhere it does nothing.
 */
export const authClient = createAuthClient({ plugins: [emailOTPClient(), passkeyClient(), oauthProviderClient()] });

/** Whether this browser can use passkeys at all. */
export const passkeysSupported = () => typeof window !== 'undefined' && 'PublicKeyCredential' in window;
