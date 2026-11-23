import { ChevronLeftIcon, ChevronRightIcon } from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { BOARD } from '@/lib/map/geometry';
import styles from './LaneRail.module.css';

export interface RailBadge {
  key: string;
  /** Board y of the card the links come from or go to. */
  y: number;
  count: number;
}

interface LaneRailProps {
  side: 'left' | 'right';
  /** The hidden lane next to the window on this side. */
  label: string;
  height: number;
  /** How many links leave the window at each card. */
  badges: RailBadge[];
  onShow: () => void;
}

/** A collapsed neighbor lane at the board's edge. Click it to slide the window. */
export function LaneRail({ side, label, height, badges, onShow }: LaneRailProps) {
  const Chevron = side === 'left' ? ChevronLeftIcon : ChevronRightIcon;
  return (
    <div className={cx(styles.rail, styles[side])} style={{ width: BOARD.railWidth, height }}>
      <button type="button" className={styles.button} aria-label={`Show ${label}`} onClick={onShow}>
        <Chevron size={14} />
        <span className={styles.label}>{label}</span>
      </button>
      {badges.map((badge) => (
        <span key={badge.key} className={styles.badge} style={{ top: badge.y - 10 }} aria-hidden="true">
          {badge.count}
        </span>
      ))}
    </div>
  );
}
