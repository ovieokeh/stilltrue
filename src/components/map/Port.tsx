import type { MouseEvent, PointerEvent } from 'react';
import { cx } from '@/lib/cx';
import styles from './Port.module.css';

interface PortProps {
  className?: string;
  /** The card already has outgoing connectors. */
  filled: boolean;
  /** A wire is being drawn from this port. */
  active: boolean;
  onPointerDown: (event: PointerEvent<HTMLButtonElement>) => void;
  /** Keyboard activation (Enter/Space). Pointer clicks are handled on release. */
  onKeyboardActivate: () => void;
}

/** The dot on a card's right edge. Drag it to connect; click it to add a linked card. */
export function Port({ className, filled, active, onPointerDown, onKeyboardActivate }: PortProps) {
  return (
    <button
      type="button"
      className={cx(styles.port, className)}
      data-filled={filled || undefined}
      data-active={active || undefined}
      aria-label="Add a linked card. Drag to connect to an existing one."
      onPointerDown={onPointerDown}
      onClick={(event: MouseEvent) => {
        // detail is 0 for keyboard-triggered clicks.
        if (event.detail === 0) onKeyboardActivate();
      }}
    >
      <span className={styles.dot} />
    </button>
  );
}
