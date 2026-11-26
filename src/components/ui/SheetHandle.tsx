import styles from './SheetHandle.module.css';

/** The grab bar at the top of a phone sheet. Hidden on wider screens, where sheets don't drag. */
export function SheetHandle() {
  return <span className={styles.handle} aria-hidden="true" />;
}
