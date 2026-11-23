import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';
import styles from './SiteHeader.module.css';

interface SiteHeaderProps {
  /** Shown after a divider, next to the logo (e.g. the map title). */
  children?: ReactNode;
  /** Shown at the right, before the theme toggle. */
  actions?: ReactNode;
  /** Constrain to the page container instead of spanning full width. */
  contained?: boolean;
}

export function SiteHeader({ children, actions, contained = false }: SiteHeaderProps) {
  return (
    <header className={cx(styles.header, contained && styles.contained)}>
      <Logo />
      {children ? (
        <>
          <span className={styles.divider} aria-hidden="true" />
          <div className={styles.slot}>{children}</div>
        </>
      ) : (
        <span className={styles.spacer} />
      )}
      {actions}
      <ThemeToggle />
    </header>
  );
}
