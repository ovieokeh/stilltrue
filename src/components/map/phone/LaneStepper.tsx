'use client';

import { IconButton } from '@/components/ui/IconButton';
import { ChevronLeftIcon, ChevronRightIcon } from '@/components/ui/icons';
import { InfoTip } from '@/components/ui/InfoTip';
import { cx } from '@/lib/cx';
import { COLUMNS, LAST_COLUMN } from '@/lib/map/columns';
import styles from './LaneStepper.module.css';

interface LaneStepperProps {
  col: number;
  infoOpen: boolean;
  onGo: (col: number) => void;
  onToggleInfo: () => void;
  onCloseInfo: () => void;
}

/** The current lane's name and arrows to step. Position among the five is shown by the mini-map at the bottom. */
export function LaneStepper({ col, infoOpen, onGo, onToggleInfo, onCloseInfo }: LaneStepperProps) {
  const column = COLUMNS[col];
  const prev = COLUMNS[col - 1];
  const next = COLUMNS[col + 1];

  return (
    <nav className={styles.stepper} aria-label="Current lane">
      <IconButton
        size="lg"
        label={prev ? `Previous lane: ${prev.label}` : 'First lane'}
        disabled={col === 0}
        className={styles.arrow}
        onClick={() => onGo(col - 1)}
      >
        <ChevronLeftIcon size={18} />
      </IconButton>

      <div className={styles.center}>
        <div className={styles.titleRow}>
          <h1 className={cx(styles.title, column.key === 'assumptions' && styles.brand)} aria-live="polite">
            {column.label}
          </h1>
          <InfoTip label={`About ${column.label}`} open={infoOpen} onToggle={onToggleInfo} onClose={onCloseInfo}>
            {column.info}
          </InfoTip>
        </div>
      </div>

      <IconButton
        size="lg"
        label={next ? `Next lane: ${next.label}` : 'Last lane'}
        disabled={col === LAST_COLUMN}
        className={styles.arrow}
        onClick={() => onGo(col + 1)}
      >
        <ChevronRightIcon size={18} />
      </IconButton>
    </nav>
  );
}
