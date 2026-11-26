'use client';

import { InfoTip } from '@/components/ui/InfoTip';
import { cx } from '@/lib/cx';
import type { ColumnSpec } from '@/lib/map/columns';
import { BOARD } from '@/lib/map/geometry';
import styles from './Lane.module.css';

interface LanePlacement {
  x: number;
  width: number;
  /** Outside the visible window. */
  hidden: boolean;
}

/** The tinted strip behind a lane's cards. */
export function LaneBackground({
  x,
  width,
  hidden,
  boardHeight,
  candidate,
}: LanePlacement & { boardHeight: number; candidate: boolean }) {
  return (
    <div
      className={cx(styles.background, candidate && styles.candidate)}
      data-hidden={hidden || undefined}
      style={{
        width: width + 20,
        height: boardHeight - BOARD.top + 4,
        transform: `translate(${x - 10}px, ${BOARD.top - 12}px)`,
      }}
      aria-hidden="true"
    />
  );
}

interface LaneHeaderProps extends LanePlacement {
  column: ColumnSpec;
  infoOpen: boolean;
  onToggleInfo: () => void;
  onCloseInfo: () => void;
}

export function LaneHeader({ x, width, hidden, column, infoOpen, onToggleInfo, onCloseInfo }: LaneHeaderProps) {
  return (
    <div
      className={cx(styles.header, infoOpen && styles.headerOpen, column.key === 'assumptions' && styles.brand)}
      data-hidden={hidden || undefined}
      inert={hidden}
      style={{ width, transform: `translateX(${x}px)` }}
    >
      <h2 className={styles.label}>{column.label}</h2>
      <InfoTip label={`About ${column.label}`} open={infoOpen} onToggle={onToggleInfo} onClose={onCloseInfo}>
        {column.info}
      </InfoTip>
    </div>
  );
}
