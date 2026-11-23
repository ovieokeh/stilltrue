'use client';

import { IconButton } from '@/components/ui/IconButton';
import { CloseIcon, PlusIcon } from '@/components/ui/icons';
import { BOARD } from '@/lib/map/geometry';
import type { Point } from '@/lib/map/types';
import styles from './BoardControls.module.css';

interface AddCardButtonProps {
  x: number;
  y: number;
  width: number;
  hidden: boolean;
  label: string;
  onAdd: () => void;
}

/** The dashed slot under a lane's last card. */
export function AddCardButton({ x, y, width, hidden, label, onAdd }: AddCardButtonProps) {
  return (
    <div
      className={styles.addSlot}
      data-hidden={hidden || undefined}
      inert={hidden}
      style={{ width, height: BOARD.addHeight, transform: `translate(${x}px, ${y}px)` }}
    >
      <button type="button" className={styles.add} aria-label={label} title={label} onClick={onAdd}>
        <PlusIcon size={14} />
      </button>
    </div>
  );
}

/** Shown at the middle of the selected connector. */
export function RemoveLinkButton({ at, onRemove }: { at: Point; onRemove: () => void }) {
  return (
    <div className={styles.removeLink} style={{ left: at.x - 16, top: at.y - 16 }}>
      <IconButton label="Remove connection" variant="accent" onClick={onRemove}>
        <CloseIcon size={12} />
      </IconButton>
    </div>
  );
}
