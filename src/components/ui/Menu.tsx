'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { IconButton } from './IconButton';
import styles from './Menu.module.css';

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
  onSelect: () => void;
}

interface MenuProps {
  /** Accessible name of the trigger. */
  label: string;
  icon: ReactNode;
  items: MenuItem[];
}

/**
 * An icon button that opens a short list of actions below it.
 * Closes on selection, outside press, or Escape.
 */
export function Menu({ label, icon, items }: MenuProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const firstItem = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    firstItem.current?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={root} className={styles.root}>
      <IconButton
        size="lg"
        label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        {icon}
      </IconButton>
      {open ? (
        <div id={menuId} role="menu" className={styles.menu}>
          {items.map((item, index) => (
            <button
              key={item.label}
              ref={index === items.findIndex((i) => !i.disabled) ? firstItem : undefined}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              className={styles.item}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
