import styles from './MapTitle.module.css';

export function MapTitle({ value, onChange }: { value: string; onChange: (title: string) => void }) {
  return (
    <input
      type="text"
      className={styles.title}
      value={value}
      placeholder="Untitled map"
      aria-label="Map title"
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
