import { FlaskIcon } from '@/components/ui/icons';
import styles from './TestButton.module.css';

interface TestButtonProps {
  /** A check-in is due: shows a dot. */
  due: boolean;
  expanded: boolean;
  onClick: () => void;
}

/** Header action that opens the Test panel. */
export function TestButton({ due, expanded, onClick }: TestButtonProps) {
  return (
    <button
      type="button"
      className={styles.button}
      aria-expanded={expanded}
      aria-label={due ? 'Test, check-in due' : 'Test'}
      onClick={onClick}
    >
      <FlaskIcon size={15} />
      <span className={styles.label}>Test</span>
      {due ? <span className={styles.due} aria-hidden="true" /> : null}
    </button>
  );
}
