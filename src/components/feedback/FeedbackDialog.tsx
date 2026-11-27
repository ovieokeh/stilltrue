'use client';

import { useState } from 'react';
import { Dialog, dialogStyles } from '@/components/ui/Dialog';
import { MessageIcon } from '@/components/ui/icons';
import { feedbackMailto, MAX_MESSAGE, type FeedbackContext, type FeedbackKind } from '@/lib/feedback/email';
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

const COPY = {
  feedback: {
    title: 'Send feedback',
    subtitle:
      'What’s working, what’s confusing, what’s missing? It goes straight to the person who builds StillTrue. Your map isn’t included.',
    messageLabel: 'Message',
    messagePlaceholder: 'What happened, or what would help?',
    emailNote: 'optional, for a reply',
    sent: 'Your message is on its way.',
  },
  pilot: {
    title: 'Join the coach pilot',
    subtitle: 'Leave your email and a line about your practice. You’ll get a reply by email about trying StillTrue with your clients.',
    messageLabel: 'About your practice',
    messagePlaceholder: 'e.g. I coach leaders through Immunity to Change, about ten clients a year.',
    emailNote: '',
    sent: 'You’re on the list. You’ll get a reply by email.',
  },
} as const;

/**
 * A short form that emails the person who builds StillTrue.
 * - feedback (from the map's menu): a message, and an email only if they want a reply.
 * - pilot (from the landing page's coach section): an email, and a line about their practice.
 * If sending fails, it offers the same text as an email instead, so nothing typed is lost.
 */
export function FeedbackDialog({ kind = 'feedback', onClose }: { kind?: FeedbackKind; onClose: () => void }) {
  const copy = COPY[kind];
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  // A field people never see; bots that fill in every field give themselves away.
  const [website, setWebsite] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const filled = kind === 'pilot' ? /\S+@\S+\.\S+/.test(email.trim()) : message.trim().length > 0;
  const ready = filled && status.kind !== 'sending';

  const send = async () => {
    if (!ready) return;
    setStatus({ kind: 'sending' });
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, message, email: email.trim(), website, context: context() }),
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

  const messageField = (
    <label className={dialogStyles.field}>
      <span className={dialogStyles.label}>{copy.messageLabel}</span>
      <textarea
        className={`${dialogStyles.textarea} ${styles.message}`}
        value={message}
        maxLength={MAX_MESSAGE}
        placeholder={copy.messagePlaceholder}
        onChange={(event) => setMessage(event.target.value)}
      />
    </label>
  );
  const emailField = (
    <label className={dialogStyles.field}>
      <span className={dialogStyles.label}>
        Your email{copy.emailNote ? <em>{copy.emailNote}</em> : null}
      </span>
      <input
        className={dialogStyles.input}
        type="email"
        inputMode="email"
        autoComplete="email"
        required={kind === 'pilot'}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
    </label>
  );

  if (status.kind === 'sent') {
    return (
      <Dialog
        title="Thank you"
        subtitle={copy.sent}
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
      title={copy.title}
      subtitle={copy.subtitle}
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
      {/* A pilot sign-up is about the email; feedback is about the message. */}
      {kind === 'pilot' ? emailField : messageField}
      {kind === 'pilot' ? messageField : emailField}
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
          <a href={feedbackMailto(kind === 'pilot' ? `${email}\n\n${message}`.trim() : message, kind)}>Email it instead</a>
        </p>
      ) : null}
    </Dialog>
  );
}
