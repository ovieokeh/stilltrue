'use client';

import { passkeyClient } from '@better-auth/passkey/client';
import { magicLinkClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

/** Sign-in from the browser: emailed links and passkeys. Talks to /api/auth on this site. */
export const authClient = createAuthClient({ plugins: [magicLinkClient(), passkeyClient()] });

/** Whether this browser can use passkeys at all. */
export const passkeysSupported = () => typeof window !== 'undefined' && 'PublicKeyCredential' in window;
