import { SparkIcon } from '@/components/ui/icons';
import styles from './RefineButton.module.css';

interface RefineButtonProps {
  running: boolean;
  /** Open suggestions. */
  count: number;
  expanded: boolean;
  onClick: () => void;
}

/** Header action that opens the Refine panel (and starts a review if there is none). */
export function RefineButton({ running, count, expanded, onClick }: RefineButtonProps) {
  const label = running ? 'Refining…' : 'Refine';
  return (
    <button
      type="button"
      className={styles.button}
      aria-expanded={expanded}
      aria-label={count > 0 ? `${label}, ${count} suggestion${count === 1 ? '' : 's'}` : label}
      onClick={onClick}
    >
      {running ? <span className={styles.spinner} aria-hidden="true" /> : <SparkIcon size={15} />}
      <span className={styles.label}>{label}</span>
      {count > 0 && !running ? (
        <span className={styles.count} aria-hidden="true">
          {count}
        </span>
      ) : null}
    </button>
  );
}
