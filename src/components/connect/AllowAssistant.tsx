'use client';

import { useState } from 'react';
import { Dialog, dialogStyles } from '@/components/ui/Dialog';
import { LinkedCardsIcon } from '@/components/ui/icons';
import { authClient } from '@/lib/auth/client';
import { EXPECTED_ACCOUNT } from '@/lib/auth/account';
import styles from './Connect.module.css';

interface AllowAssistantProps {
  name: string;
  /** Where its sign-in returns to. Unlike the name, the assistant can't choose this freely. */
  host: string;
  email: string;
  userId: string;
}

/**
 * /connect/allow: the consent step. Allowing returns the browser to the assistant with a code it
 * trades for tokens. Better Auth reads the signed request from this page's query (oauthProviderClient).
 */
export function AllowAssistant({ name, host, email, userId }: AllowAssistantProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const answer = async (accept: boolean) => {
    setBusy(true);
    setError(null);
    const { data, error: failure } = await authClient.$fetch<{ url?: string }>('/oauth2/consent', {
      method: 'POST',
      headers: { [EXPECTED_ACCOUNT]: userId },
      body: { accept },
    });
    if (failure) {
      setBusy(false);
      setError(failure.message ?? 'That didn’t go through. Go back to the assistant and connect again.');
      return;
    }
    // Better Auth's client usually follows the redirect itself; this covers it if not.
    if (data?.url) window.location.href = data.url;
  };

  return (
    <Dialog
      title={`Allow ${name} to use your map?`}
      subtitle={`It returns to ${host || 'an unknown address'}${email ? `, connected to ${email}` : ''}.`}
      icon={<LinkedCardsIcon size={20} />}
      onSubmit={() => void answer(true)}
      onClose={() => void answer(false)}
      footer={
        <>
          <button type="button" className={dialogStyles.quiet} disabled={busy} onClick={() => void answer(false)}>
            Don’t allow
          </button>
          <span className={dialogStyles.grow} />
          <button type="submit" className={dialogStyles.primary} disabled={busy}>
            {busy ? 'Connecting…' : 'Allow'}
          </button>
        </>
      }
    >
      <ul className={styles.list}>
        <li>Read your map, your tests and the map’s history.</li>
        <li>Add and change cards, tests and your coaching notes, and put back older versions. Every change is saved as a version you can undo.</li>
        <li>Disconnect it any time in Account.</li>
      </ul>
      {name === 'An assistant' || !host ? null : (
        <p className={styles.note}>Only allow it if you just asked {host} to connect to StillTrue.</p>
      )}
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}
