import Link from 'next/link';
import styles from './SiteFooter.module.css';

const BOOK_URL = 'https://search.worldcat.org/title/231580325';

/** The `#disclaimer` note is what the landing page's asterisk links to. */
export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <span id="disclaimer">
        <span className={styles.mark}>*</span> StillTrue · After{' '}
        <a className={styles.book} href={BOOK_URL} target="_blank" rel="noopener noreferrer">
          Immunity to Change
        </a>{' '}
        by Robert Kegan &amp; Lisa Laskow Lahey. Not affiliated with Minds at Work.
      </span>
      <span>
        Not a substitute for therapy or medical care. ·{' '}
        <Link className={styles.book} href="/privacy">
          Privacy
        </Link>
      </span>
    </footer>
  );
}
