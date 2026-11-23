import Link from 'next/link';
import styles from './Logo.module.css';

/** Two linked cards: the mark, followed by the wordmark (hidden on narrow screens). */
export function Logo() {
  return (
    <Link href="/" className={styles.logo} aria-label="Immunity Map home">
      <svg
        width="22"
        height="22"
        viewBox="0 0 22 22"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.4}
        aria-hidden="true"
        focusable="false"
      >
        <rect x="1.5" y="3.5" width="7" height="6" rx="1.5" />
        <rect x="13.5" y="12.5" width="7" height="6" rx="1.5" />
        <path d="M8.5 6.5C12 6.5 10 15.5 13.5 15.5" />
      </svg>
      <span className={styles.word} aria-hidden="true">
        Immunity Map
      </span>
    </Link>
  );
}
