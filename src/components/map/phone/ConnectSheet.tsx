'use client';

import { useEffect } from 'react';
import { ArrowRightIcon, PlusIcon } from '@/components/ui/icons';
import { useSheetDrag } from '@/components/ui/useSheetDrag';
import { COLUMNS } from '@/lib/map/columns';
import type { MapCard } from '@/lib/map/types';
import styles from './ConnectSheet.module.css';

interface ConnectSheetProps {
  source: MapCard;
  targetCol: number;
  /** Cards in the next lane, in order. */
  targets: MapCard[];
  linked: ReadonlySet<string>;
  onToggle: (targetId: string, linked: boolean) => void;
  onNew: () => void;
  onClose: () => void;
}

/**
 * A bottom sheet for linking a card to cards in the next lane.
 * Uses a modal <dialog>: focus is trapped, and Escape, a backdrop tap or dragging the top down closes it.
 */
export function ConnectSheet({ source, targetCol, targets, linked, onToggle, onNew, onClose }: ConnectSheetProps) {
  const sheet = useSheetDrag<HTMLDialogElement>({
    detents: ['full'],
    initial: 'full',
    onDismiss: () => sheet.sheetRef.current?.close(),
  });
  const dialog = sheet.sheetRef;
  const target = COLUMNS[targetCol];

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      className={styles.sheet}
      style={sheet.style}
      aria-label={`Connect to ${target.label}`}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
    >
      <div className={styles.body}>
        <div className={styles.grab} {...sheet.grabProps}>
          <div className={styles.handle} aria-hidden="true" />
          <p className={styles.source}>{source.text || COLUMNS[source.col].placeholder}</p>
          <h2 className={styles.to}>
            <ArrowRightIcon />
            <span>{target.label}</span>
          </h2>
        </div>
        <ul className={styles.list}>
          {targets.map((card) => (
            <li key={card.id}>
              <label className={styles.row}>
                <input
                  type="checkbox"
                  checked={linked.has(card.id)}
                  onChange={(event) => onToggle(card.id, event.target.checked)}
                />
                <span>{card.text || target.placeholder}</span>
              </label>
            </li>
          ))}
        </ul>
        <button type="button" className={styles.new} onClick={onNew}>
          <span aria-hidden="true">
            <PlusIcon size={10} />
          </span>
          {target.newLabel}
        </button>
        <button type="button" className={styles.done} onClick={() => dialog.current?.close()}>
          Done
        </button>
      </div>
    </dialog>
  );
}
