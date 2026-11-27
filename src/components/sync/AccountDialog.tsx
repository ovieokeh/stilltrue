'use client';

import { useState } from 'react';
import { Dialog, dialogStyles } from '@/components/ui/Dialog';
import { LinkedCardsIcon } from '@/components/ui/icons';
import { authClient, passkeysSupported } from '@/lib/auth/client';
import { MAX_COACH_NOTES } from '@/lib/map/storage';
import type { SyncApi } from '@/lib/sync/useSync';
import styles from './AccountDialog.module.css';

const ago = (iso: string | null) => {
  if (!iso) return 'not yet';
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours} h ago` : new Date(iso).toLocaleDateString();
};

interface AccountDialogProps {
  sync: SyncApi;
  /** How they want assistants to coach them; saved with the map. */
  coachNotes: string;
  onSaveCoachNotes: (notes: string) => void;
  onClose: () => void;
}

/**
 * Signed out: sign in with an emailed link (or a passkey) to sync the map across devices.
 * Signed in: sync status, a passkey for next time, coaching notes for assistants, and signing out.
 * When the map changed both here and in the account, it asks which copy to keep.
 */
export function AccountDialog({ sync, coachNotes, onSaveCoachNotes, onClose }: AccountDialogProps) {
  return sync.user ? (
    <SignedIn sync={sync} coachNotes={coachNotes} onSaveCoachNotes={onSaveCoachNotes} onClose={onClose} />
  ) : (
    <SignIn onClose={onClose} />
  );
}

function SignIn({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = /\S+@\S+\.\S+/.test(email.trim());

  const sendLink = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    const { error: failure } = await authClient.signIn.magicLink({ email: email.trim(), callbackURL: '/map' });
    setBusy(false);
    if (failure) setError(failure.message ?? 'The link couldn’t be sent.');
    else setSentTo(email.trim());
  };

  const usePasskey = async () => {
    setError(null);
    const result = await authClient.signIn.passkey();
    if (result?.error) setError(result.error.message ?? 'That passkey didn’t work.');
  };

  if (sentTo) {
    return (
      <Dialog
        title="Check your email"
        subtitle={`A sign-in link is on its way to ${sentTo}. Open it on this device. It works once and expires in 15 minutes.`}
        icon={<LinkedCardsIcon size={20} />}
        onSubmit={onClose}
        onClose={onClose}
        footer={
          <>
            <button type="button" className={dialogStyles.quiet} onClick={() => setSentTo(null)}>
              Use another email
            </button>
            <span className={dialogStyles.grow} />
            <button type="submit" className={dialogStyles.primary}>
              Done
            </button>
          </>
        }
      >
        {null}
      </Dialog>
    );
  }

  return (
    <Dialog
      title="Sign in to sync"
      subtitle="Your map stays on this device until you sign in. Signed in, it syncs across your devices, keeps a history of every change, and assistants like ChatGPT can reach it."
      icon={<LinkedCardsIcon size={20} />}
      onSubmit={() => void sendLink()}
      onClose={onClose}
      footer={
        <>
          {passkeysSupported() ? (
            <button type="button" className={dialogStyles.quiet} onClick={() => void usePasskey()}>
              Use a passkey
            </button>
          ) : null}
          <span className={dialogStyles.grow} />
          <button type="submit" className={dialogStyles.primary} disabled={!valid || busy}>
            {busy ? 'Sending…' : 'Email me a link'}
          </button>
        </>
      }
    >
      <label className={dialogStyles.field}>
        <span className={dialogStyles.label}>Email</span>
        <input
          className={dialogStyles.input}
          type="email"
          inputMode="email"
          autoComplete="email webauthn"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      <p className={styles.note}>No password. We email you a link, and you can add a passkey once you’re in.</p>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}

function SignedIn({ sync, coachNotes, onSaveCoachNotes, onClose }: AccountDialogProps) {
  const [notes, setNotes] = useState(coachNotes);
  const [passkeyNote, setPasskeyNote] = useState<string | null>(null);
  const notesChanged = notes.trim() !== coachNotes.trim();

  const addPasskey = async () => {
    setPasskeyNote(null);
    const result = await authClient.passkey.addPasskey({ name: 'StillTrue' });
    setPasskeyNote(
      result?.error ? (result.error.message ?? 'The passkey wasn’t added.') : 'Passkey added. Next time, sign in with it instead of an email link.',
    );
  };

  const statusLine =
    sync.status === 'conflict'
      ? 'Your map changed here and in your account. Choose which to keep.'
      : sync.status === 'error'
        ? `Not synced: ${sync.error?.message ?? 'something went wrong'}`
        : sync.status === 'syncing'
          ? 'Syncing…'
          : `Synced ${ago(sync.syncedAt)}.`;

  return (
    <Dialog
      title="Your account"
      subtitle={`${sync.user?.email} · ${statusLine}`}
      icon={<LinkedCardsIcon size={20} />}
      onSubmit={onClose}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className={dialogStyles.quiet}
            onClick={() => {
              void sync.signOut();
              onClose();
            }}
          >
            Sign out
          </button>
          <span className={dialogStyles.grow} />
          <button type="submit" className={dialogStyles.primary}>
            Done
          </button>
        </>
      }
    >
      {sync.conflict ? (
        <div className={styles.conflict}>
          <p>
            {sync.conflict.version === 0
              ? 'Your account is empty, and the map on this device was synced with another account.'
              : `Your account’s copy was saved ${ago(sync.conflict.updatedAt)} and has ${sync.conflict.doc.cards.length} cards.`}
          </p>
          <div className={styles.choices}>
            <button type="button" className={dialogStyles.secondary} onClick={() => void sync.resolve('server')}>
              {sync.conflict.version === 0 ? 'Start empty here' : 'Use the account’s copy'}
            </button>
            <button type="button" className={dialogStyles.secondary} onClick={() => void sync.resolve('local')}>
              Keep this device’s
            </button>
          </div>
        </div>
      ) : null}

      {passkeysSupported() ? (
        <div className={styles.passkey}>
          <button type="button" className={dialogStyles.secondary} onClick={() => void addPasskey()}>
            Add a passkey
          </button>
          <span className={styles.note}>{passkeyNote ?? 'Sign in with Face ID, Touch ID or your device PIN next time.'}</span>
        </div>
      ) : null}

      <div className={dialogStyles.field}>
        <label className={dialogStyles.label} htmlFor="coach-notes">
          How should assistants coach you?<em>optional</em>
        </label>
        <textarea
          id="coach-notes"
          className={dialogStyles.textarea}
          rows={3}
          maxLength={MAX_COACH_NOTES}
          value={notes}
          placeholder="e.g. Be brief. Call out when I’m vague or avoiding something. No cheerleading."
          onChange={(event) => setNotes(event.target.value)}
        />
        <div className={styles.notesRow}>
          <span className={styles.note}>Every assistant reads this first. You can also just tell it.</span>
          <button type="button" className={dialogStyles.secondary} disabled={!notesChanged} onClick={() => onSaveCoachNotes(notes)}>
            {notesChanged ? 'Save' : 'Saved'}
          </button>
        </div>
      </div>

      <p className={styles.note}>Connecting ChatGPT or Claude by signing in is coming next.</p>
    </Dialog>
  );
}
