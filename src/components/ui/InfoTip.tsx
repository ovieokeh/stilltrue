'use client';

import { useId, type ReactNode } from 'react';
import styles from './InfoTip.module.css';

interface InfoTipProps {
  label: string;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  children: ReactNode;
}

/**
 * A small "i" trigger with a note below it.
 * Controlled, so a parent can keep only one open at a time.
 * The note is positioned against the nearest positioned ancestor.
 */
export function InfoTip({ label, open, onToggle, onClose, children }: InfoTipProps) {
  const noteId = useId();
  return (
    <>
      <button
        type="button"
        className={styles.trigger}
        aria-label={label}
        aria-expanded={open}
        aria-controls={noteId}
        onClick={onToggle}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose();
        }}
      >
        <span className={styles.glyph} aria-hidden="true">
          i
        </span>
      </button>
      {open ? (
        <span id={noteId} role="note" className={styles.note}>
          {children}
        </span>
      ) : null}
    </>
  );
}
