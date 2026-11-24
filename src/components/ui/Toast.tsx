'use client';

import { useEffect } from 'react';
import { CheckIcon } from './icons';
import styles from './Toast.module.css';

interface ToastProps {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onDone: () => void;
  /** How long it stays, in ms. */
  duration?: number;
}

/** A short confirmation at the bottom of the screen, with one optional action. */
export function Toast({ message, actionLabel, onAction, onDone, duration = 6000 }: ToastProps) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, duration);
    return () => window.clearTimeout(timer);
  }, [duration, message, onDone]);

  return (
    <div className={styles.toast} role="status">
      <CheckIcon size={16} />
      <span className={styles.message}>{message}</span>
      {actionLabel && onAction ? (
        <button
          type="button"
          className={styles.action}
          onClick={() => {
            onAction();
            onDone();
          }}
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
