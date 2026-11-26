'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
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
 * While open, a tap or click anywhere else (or Escape) closes it.
 */
export function InfoTip({ label, open, onToggle, onClose, children }: InfoTipProps) {
  const noteId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const note = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (trigger.current?.contains(target) || note.current?.contains(target)) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    // Capture, so a tap that also hits a button elsewhere still closes the note first.
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, open]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-label={label}
        aria-expanded={open}
        aria-controls={noteId}
        onClick={onToggle}
      >
        <span className={styles.glyph} aria-hidden="true">
          i
        </span>
      </button>
      {open ? (
        <span ref={note} id={noteId} role="note" className={styles.note}>
          {children}
        </span>
      ) : null}
    </>
  );
}
