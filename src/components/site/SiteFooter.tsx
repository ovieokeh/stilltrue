import styles from './SiteFooter.module.css';

const BOOK_URL = 'https://search.worldcat.org/title/231580325';

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <span>
        After{' '}
        <a className={styles.book} href={BOOK_URL} target="_blank" rel="noopener noreferrer">
          Immunity to Change
        </a>{' '}
        by Robert Kegan &amp; Lisa Laskow Lahey
      </span>
    </footer>
  );
}
