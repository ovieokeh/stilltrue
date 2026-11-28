'use client';

import { useState } from 'react';
import { Dialog, dialogStyles } from '@/components/ui/Dialog';
import { LinkedCardsIcon } from '@/components/ui/icons';
import { authClient, passkeysSupported } from '@/lib/auth/client';
import { EXPECTED_ACCOUNT } from '@/lib/auth/account';
import { forgetPendingCode, pendingCode, rememberPendingCode } from '@/lib/auth/pending';
import { MAX_COACH_NOTES } from '@/lib/map/storage';
import type { SyncApi } from '@/lib/sync/useSync';
import { useWorkspace } from '@/lib/workspace/context';
import { announceBrowserSessionChange } from '@/lib/workspace/session';
import styles from './AccountDialog.module.css';
import { AssistantsSection } from './AssistantsSection';
import { NudgesSection } from './NudgesSection';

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
  onCopyLocal?: () => void;
  onExport: () => void;
  onClose: () => void;
}

/**
 * Signed out: sign in with an emailed code (or a passkey) to sync the map across devices.
 * Signed in: sync status, a passkey for next time, coaching notes for assistants, and signing out.
 * When the map changed both here and in the account, it asks which copy to keep.
 */
export function AccountDialog(props: AccountDialogProps) {
  return props.sync.user ? <SignedIn {...props} userId={props.sync.user.id} /> : <SignIn onClose={props.onClose} />;
}

const CODE_LENGTH = 6;

const SIGN_IN_SUBTITLE =
  'Signed-in accounts have separate maps. You can choose to copy a map from this device after signing in.';

/** Sign in with an emailed code or a passkey. Also used on /connect, when an assistant asks to connect. */
export function SignIn({
  onClose,
  title = 'Sign in to sync',
  subtitle = SIGN_IN_SUBTITLE,
}: {
  onClose: () => void;
  title?: string;
  subtitle?: string;
}) {
  // A code sent before the page reloaded (e.g. after switching apps to copy it) picks up at the code step.
  const [sentTo, setSentTo] = useState<string | null>(() => (typeof window === 'undefined' ? null : pendingCode()));
  const [email, setEmail] = useState(sentTo ?? '');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = /\S+@\S+\.\S+/.test(email.trim());

  const sendCode = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    const { error: failure } = await authClient.emailOtp.sendVerificationOtp({ email: email.trim(), type: 'sign-in' });
    setBusy(false);
    if (failure) setError(failure.message ?? 'The code couldn’t be sent.');
    else {
      setSentTo(email.trim());
      setCode('');
      rememberPendingCode(email.trim());
    }
  };

  const checkCode = async (value: string) => {
    if (!sentTo || value.length !== CODE_LENGTH || busy) return;
    setBusy(true);
    setError(null);
    const { error: failure } = await authClient.signIn.emailOtp({ email: sentTo, otp: value });
    setBusy(false);
    // On success the session changes and the dialog shows the account instead.
    if (failure) setError(failure.message ?? 'That code didn’t work. Check it, or send a new one.');
    else {
      forgetPendingCode();
      announceBrowserSessionChange();
    }
  };

  const usePasskey = async () => {
    setError(null);
    const result = await authClient.signIn.passkey();
    if (result?.error) setError(result.error.message ?? 'That passkey didn’t work.');
    else if (result?.data) {
      forgetPendingCode();
      announceBrowserSessionChange();
    }
  };

  const errorLine = error ? (
    <p className={styles.error} role="alert">
      {error}
    </p>
  ) : null;

  if (sentTo) {
    return (
      <Dialog
        key="code"
        title="Enter your code"
        subtitle={`We sent a ${CODE_LENGTH}-digit code to ${sentTo}. It expires in 10 minutes.`}
        icon={<LinkedCardsIcon size={20} />}
        onSubmit={() => void checkCode(code)}
        onClose={onClose}
        footer={
          <>
            <button type="button" className={dialogStyles.quiet} onClick={() => {
                forgetPendingCode();
                setSentTo(null);
              }}
            >
              Use another email
            </button>
            <span className={dialogStyles.grow} />
            <button type="submit" className={dialogStyles.primary} disabled={code.length !== CODE_LENGTH || busy}>
              {busy ? 'Checking…' : 'Sign in'}
            </button>
          </>
        }
      >
        <label className={dialogStyles.field}>
          <span className={dialogStyles.label}>Code</span>
          <input
            className={`${dialogStyles.input} ${styles.code}`}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={CODE_LENGTH}
            value={code}
            onChange={(event) => {
              const digits = event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH);
              setCode(digits);
              if (digits.length === CODE_LENGTH) void checkCode(digits);
            }}
          />
        </label>
        <p className={styles.note}>
          Not there? Check spam, or{' '}
          <button type="button" className={styles.inlineLink} disabled={busy} onClick={() => void sendCode()}>
            send a new code
          </button>
          .
        </p>
        {errorLine}
      </Dialog>
    );
  }

  return (
    <Dialog
      key="email"
      title={title}
      subtitle={subtitle}
      icon={<LinkedCardsIcon size={20} />}
      onSubmit={() => void sendCode()}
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
            {busy ? 'Sending…' : 'Email me a code'}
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
      <p className={styles.note}>
        No password. We email you a code, and you can add a passkey once you’re in.{' '}
        <a className={styles.inlineLink} href="/privacy" target="_blank" rel="noopener">
          How we keep your map
        </a>
      </p>
      {errorLine}
    </Dialog>
  );
}

function SignedIn({ sync, userId, coachNotes, onSaveCoachNotes, onCopyLocal, onExport, onClose }: AccountDialogProps & { userId: string }) {
  const { isCurrent, signal } = useWorkspace();
  const [notes, setNotes] = useState(coachNotes);
  const [passkeyNote, setPasskeyNote] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const notesChanged = notes.trim() !== coachNotes.trim();

  if (confirmDelete) return <DeleteAccount sync={sync} onExport={onExport} onBack={() => setConfirmDelete(false)} onClose={onClose} />;

  const addPasskey = async () => {
    setPasskeyNote(null);
    if (!isCurrent()) return;
    const result = await authClient.passkey.addPasskey({
      name: 'StillTrue',
      fetchOptions: { headers: { [EXPECTED_ACCOUNT]: userId }, signal: signal() },
    });
    if (!isCurrent()) return;
    setPasskeyNote(
      result?.error ? (result.error.message ?? 'The passkey wasn’t added.') : 'Passkey added. Next time, sign in with it instead of an emailed code.',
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
            onClick={async () => {
              const failure = await sync.signOut();
              if (failure) setSignOutError(failure);
              else onClose();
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
              ? 'Your account has no synced map yet.'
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

      <NudgesSection email={sync.user?.email ?? 'your email'} />

      <AssistantsSection />

      <p className={styles.note}>Signing out hides this account’s map and AI settings until you sign in again.</p>
      {signOutError ? <p className={styles.error} role="alert">{signOutError}</p> : null}
      {onCopyLocal ? (
        <button type="button" className={dialogStyles.secondary} onClick={onCopyLocal}>Copy the signed-out map…</button>
      ) : null}
      <p className={styles.note}>
        <a className={styles.inlineLink} href="/privacy" target="_blank" rel="noopener">
          Privacy
        </a>
        {' · '}
        <button type="button" className={styles.dangerLink} onClick={() => setConfirmDelete(true)}>
          Delete my account…
        </button>
      </p>
    </Dialog>
  );
}

/** The confirmation step: says exactly what goes and what stays, then deletes. */
function DeleteAccount({ sync, onExport, onBack, onClose }: { sync: SyncApi; onExport: () => void; onBack: () => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setBusy(true);
    setError(null);
    const failure = await sync.deleteAccount();
    setBusy(false);
    if (failure) setError(failure);
    else onClose();
  };

  return (
    <Dialog
      key="delete"
      title="Delete your account?"
      subtitle={sync.user?.email}
      icon={<LinkedCardsIcon size={20} />}
      onSubmit={() => void remove()}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={dialogStyles.quiet} onClick={onBack} disabled={busy}>
            Cancel
          </button>
          <span className={dialogStyles.grow} />
          <button type="submit" className={`${dialogStyles.primary} ${styles.danger}`} disabled={busy}>
            {busy ? 'Deleting…' : 'Delete account'}
          </button>
        </>
      }
    >
      <ul className={styles.deleteList}>
        <li>Your account, synced map, its whole history and your passkeys are removed from the server now.</li>
        <li>Assistants connected to your map lose access.</li>
        <li>Copies in the nightly backups are gone within 14 days.</li>
        <li>This account’s map, reviews, and AI settings are removed from this browser. You can export the map first.</li>
      </ul>
      <button type="button" className={dialogStyles.secondary} onClick={onExport} disabled={busy}>Export map</button>
      <p className={styles.note}>This can’t be undone.</p>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}
