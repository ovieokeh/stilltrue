import styles from './ExampleBanner.module.css';

/** Shown on /map?example, whose changes are never saved. */
export function ExampleBanner() {
  return (
    <div className={styles.banner} role="status">
      <span>Example map. Changes here aren’t saved.</span>
      {/* A full page load, so the saved map is read fresh. */}
      <a className={styles.link} href="/map">
        Open my map
      </a>
    </div>
  );
}
