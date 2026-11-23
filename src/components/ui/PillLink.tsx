import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRightIcon } from './icons';
import styles from './PillLink.module.css';

interface PillLinkProps {
  href: string;
  children: ReactNode;
}

/** Primary call to action: an ink pill with a trailing arrow. */
export function PillLink({ href, children }: PillLinkProps) {
  return (
    <Link href={href} className={styles.pill}>
      <span>{children}</span>
      <ArrowRightIcon className={styles.arrow} />
    </Link>
  );
}
