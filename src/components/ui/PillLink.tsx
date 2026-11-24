import Link from 'next/link';
import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { ArrowRightIcon } from './icons';
import styles from './PillLink.module.css';

interface PillLinkProps {
  href: string;
  children: ReactNode;
  /** A shorter pill without the arrow, for headers. */
  small?: boolean;
}

/** Primary call to action: an ink pill, with a trailing arrow unless small. */
export function PillLink({ href, children, small = false }: PillLinkProps) {
  return (
    <Link href={href} className={cx(styles.pill, small && styles.small)}>
      <span>{children}</span>
      {small ? null : <ArrowRightIcon className={styles.arrow} />}
    </Link>
  );
}
