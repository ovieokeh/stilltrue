'use client';

import { useEffect, useId, useRef, type FormEvent, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import styles from './Dialog.module.css';

interface DialogProps {
  title: string;
  /** One line under the title. */
  subtitle?: ReactNode;
  /** Above the title, e.g. a step indicator. */
  top?: ReactNode;
  /** Buttons at the bottom. A `type="submit"` button submits. */
  footer: ReactNode;
  onSubmit: () => void;
  onClose: () => void;
  wide?: boolean;
  /** Shown in a soft square above the title. */
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}

/**
 * A modal form on the native <dialog> element: focus is trapped, Escape closes,
 * and the page behind is inert. Opens on mount; `onClose` fires however it closes.
 */
export function Dialog({ title, subtitle, top, footer, onSubmit, onClose, wide, icon, className, children }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element || element.open) return;
    element.showModal();
    // showModal focuses the first focusable element (often a toggle); start in the first text field instead.
    element.querySelector<HTMLElement>('textarea, input[type="text"], input:not([type])')?.focus();
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <dialog ref={dialog} className={cx(styles.dialog, wide && styles.wide, className)} aria-labelledby={titleId} onClose={onClose}>
      <form className={styles.form} onSubmit={submit}>
        {top}
        <div className={styles.heading}>
          {icon ? (
            <span className={styles.icon} aria-hidden="true">
              {icon}
            </span>
          ) : null}
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
        </div>
        {children}
        <div className={styles.footer}>{footer}</div>
      </form>
    </dialog>
  );
}

export const dialogStyles = styles;
