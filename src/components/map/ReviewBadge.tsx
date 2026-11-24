import { cx } from '@/lib/cx';
import styles from './ReviewBadge.module.css';

/** A small count on a card's corner. Opens that card's Refine suggestions. */
export function ReviewBadge({ count, className, onOpen }: { count: number; className?: string; onOpen: () => void }) {
  return (
    <button
      type="button"
      className={cx(styles.badge, className)}
      aria-label={`${count} suggestion${count === 1 ? '' : 's'} for this card`}
      title="Show suggestions"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={onOpen}
    >
      {count}
    </button>
  );
}
