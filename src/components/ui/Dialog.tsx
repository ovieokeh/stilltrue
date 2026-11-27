'use client';

import { useEffect, useId, type FormEvent, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { SheetHandle } from './SheetHandle';
import { useSheetDrag } from './useSheetDrag';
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
 * On phones it's a bottom sheet: drag the top part down to close it.
 */
export function Dialog({ title, subtitle, top, footer, onSubmit, onClose, wide, icon, className, children }: DialogProps) {
  const titleId = useId();
  const sheet = useSheetDrag<HTMLDialogElement>({
    detents: ['full'],
    initial: 'full',
    onDismiss: () => sheet.sheetRef.current?.close(),
  });
  const dialog = sheet.sheetRef;

  useEffect(() => {
    const element = dialog.current;
    if (!element || element.open) return;
    element.showModal();
    // showModal focuses the first focusable element. That might be a toggle, or a select that iOS
    // opens straight away. Start in the first text field instead, or on the title when there is none.
    // On touch screens, always the title: iOS doesn't move a sheet above the keyboard for a field
    // focused by code, only for one the person taps.
    const touch = window.matchMedia('(pointer: coarse)').matches;
    const field = touch
      ? null
      : element.querySelector<HTMLElement>('textarea, input[type="text"], input[type="email"], input:not([type])');
    (field ?? element.querySelector<HTMLElement>(`[id="${CSS.escape(titleId)}"]`))?.focus();
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <dialog
      ref={dialog}
      className={cx(styles.dialog, wide && styles.wide, className)}
      style={sheet.style}
      aria-labelledby={titleId}
      onClose={onClose}
    >
      <form className={styles.form} onSubmit={submit}>
        <div className={styles.grab} {...sheet.grabProps}>
          <SheetHandle />
          {top}
          <div className={styles.heading}>
            {icon ? (
              <span className={styles.icon} aria-hidden="true">
                {icon}
              </span>
            ) : null}
            <h2 id={titleId} className={styles.title} tabIndex={-1}>
              {title}
            </h2>
            {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
          </div>
        </div>
        {children}
        <div className={styles.footer}>{footer}</div>
      </form>
    </dialog>
  );
}

export const dialogStyles = styles;
