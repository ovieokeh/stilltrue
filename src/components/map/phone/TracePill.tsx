import { IconButton } from '@/components/ui/IconButton';
import { CloseIcon } from '@/components/ui/icons';
import styles from './TracePill.module.css';

/** Shows which card's chain is highlighted. */
export function TracePill({ text, onClear }: { text: string; onClear: () => void }) {
  return (
    <div className={styles.pill} role="status">
      <b className={styles.dot} aria-hidden="true" />
      <span className={styles.text}>{text}</span>
      <IconButton label="Stop tracing" className={styles.clear} onClick={onClear}>
        <CloseIcon size={12} />
      </IconButton>
    </div>
  );
}
