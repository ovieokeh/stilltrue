'use client';

import { useEffect, useRef } from 'react';
import { ArrowRightIcon, PlusIcon } from '@/components/ui/icons';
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
 * Uses a modal <dialog>: focus is trapped, Escape and a backdrop tap close it.
 */
export function ConnectSheet({ source, targetCol, targets, linked, onToggle, onNew, onClose }: ConnectSheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const target = COLUMNS[targetCol];

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      className={styles.sheet}
      aria-label={`Connect to ${target.label}`}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
    >
      <div className={styles.body}>
        <div className={styles.handle} aria-hidden="true" />
        <p className={styles.source}>{source.text || COLUMNS[source.col].placeholder}</p>
        <h2 className={styles.to}>
          <ArrowRightIcon />
          <span>{target.label}</span>
        </h2>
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
