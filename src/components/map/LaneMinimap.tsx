import { COLUMNS } from '@/lib/map/columns';
import styles from './LaneMinimap.module.css';

interface LaneMinimapProps {
  start: number;
  count: number;
  onShow: (col: number) => void;
}

/**
 * Five short bars under the board: the lanes, with the visible ones in ink.
 * Hovering a bar slides the window to that lane (scrub across to browse);
 * clicking does the same for keyboard and touch.
 */
export function LaneMinimap({ start, count, onShow }: LaneMinimapProps) {
  return (
    <nav className={styles.minimap} aria-label="Lanes">
      {COLUMNS.map((column, col) => {
        const visible = col >= start && col < start + count;
        return (
          <button
            key={column.key}
            type="button"
            className={styles.segment}
            aria-label={`Show ${column.label}`}
            aria-current={visible ? 'true' : undefined}
            title={column.label}
            onClick={() => onShow(col)}
            onPointerEnter={(event) => {
              if (event.pointerType === 'mouse') onShow(col);
            }}
          >
            <i />
          </button>
        );
      })}
    </nav>
  );
}
