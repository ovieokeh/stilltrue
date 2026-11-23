'use client';

import { IconButton } from '@/components/ui/IconButton';
import { ChevronLeftIcon, ChevronRightIcon } from '@/components/ui/icons';
import { InfoTip } from '@/components/ui/InfoTip';
import { COLUMNS, LAST_COLUMN } from '@/lib/map/columns';
import styles from './LaneStepper.module.css';

interface LaneStepperProps {
  col: number;
  infoOpen: boolean;
  onGo: (col: number) => void;
  onToggleInfo: () => void;
  onCloseInfo: () => void;
}

/** The current lane's name, its position among the five, and arrows to step. */
export function LaneStepper({ col, infoOpen, onGo, onToggleInfo, onCloseInfo }: LaneStepperProps) {
  const column = COLUMNS[col];
  const prev = COLUMNS[col - 1];
  const next = COLUMNS[col + 1];

  return (
    <nav className={styles.stepper} aria-label="Lanes">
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
          <h1 className={styles.title} aria-live="polite">
            {column.label}
          </h1>
          <InfoTip label={`About ${column.label}`} open={infoOpen} onToggle={onToggleInfo} onClose={onCloseInfo}>
            {column.info}
          </InfoTip>
        </div>
        <div className={styles.dots} aria-hidden="true">
          {COLUMNS.map((c, i) => (
            <i key={c.key} data-on={i === col || undefined} />
          ))}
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
