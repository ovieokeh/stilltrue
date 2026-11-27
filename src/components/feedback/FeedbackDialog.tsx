'use client';

import { useState } from 'react';
import { Dialog, dialogStyles } from '@/components/ui/Dialog';
import { MessageIcon } from '@/components/ui/icons';
import { feedbackMailto, MAX_MESSAGE, type FeedbackContext } from '@/lib/feedback/email';
import styles from './FeedbackDialog.module.css';

type Status = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent' } | { kind: 'failed'; message: string };

/** Details that help make sense of a message. Never the map. */
function context(): FeedbackContext {
  return {
    page: window.location.pathname,
    screen: `${window.innerWidth}x${window.innerHeight}`,
    installed: window.matchMedia('(display-mode: standalone)').matches,
  };
}

/**
 * A short feedback form: one message, and an email only if they want a reply.
 * If sending fails, it offers the same text as an email instead, so nothing typed is lost.
 */
export function FeedbackDialog({ onClose }: { onClose: () => void }) {
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  // A field people never see; bots that fill in every field give themselves away.
  const [website, setWebsite] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const ready = message.trim().length > 0 && status.kind !== 'sending';

  const send = async () => {
    if (!ready) return;
    setStatus({ kind: 'sending' });
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, email: email.trim(), website, context: context() }),
      });
      if (response.ok) {
        setStatus({ kind: 'sent' });
        return;
      }
      const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      setStatus({ kind: 'failed', message: body?.error?.message ?? 'The message couldn’t be sent.' });
    } catch {
      setStatus({ kind: 'failed', message: 'You seem to be offline.' });
    }
  };

  if (status.kind === 'sent') {
    return (
      <Dialog
        title="Thank you"
        subtitle="Your message is on its way."
        icon={<MessageIcon size={20} />}
        onSubmit={onClose}
        onClose={onClose}
        footer={
          <>
            <span className={dialogStyles.grow} />
            <button type="submit" className={dialogStyles.primary}>
              Close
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
      title="Send feedback"
      subtitle="What’s working, what’s confusing, what’s missing? It goes straight to the person who builds StillTrue. Your map isn’t included."
      icon={<MessageIcon size={20} />}
      onSubmit={() => void send()}
      onClose={onClose}
      footer={
        <>
          <span className={dialogStyles.grow} />
          <button type="button" className={dialogStyles.secondary} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={dialogStyles.primary} disabled={!ready}>
            {status.kind === 'sending' ? 'Sending…' : 'Send'}
          </button>
        </>
      }
    >
      <label className={dialogStyles.field}>
        <span className={dialogStyles.label}>Message</span>
        <textarea
          className={`${dialogStyles.textarea} ${styles.message}`}
          value={message}
          maxLength={MAX_MESSAGE}
          placeholder="What happened, or what would help?"
          onChange={(event) => setMessage(event.target.value)}
        />
      </label>
      <label className={dialogStyles.field}>
        <span className={dialogStyles.label}>
          Your email<em>optional, for a reply</em>
        </span>
        <input
          className={dialogStyles.input}
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      <input
        className={styles.trap}
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        value={website}
        onChange={(event) => setWebsite(event.target.value)}
      />
      {status.kind === 'failed' ? (
        <p className={styles.error} role="alert">
          {status.message}{' '}
          <a href={feedbackMailto(message)}>Email it instead</a>
        </p>
      ) : null}
    </Dialog>
  );
}
