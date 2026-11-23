import type { ComponentPropsWithoutRef, ElementType } from 'react';
import { cx } from '@/lib/cx';
import styles from './Sheet.module.css';

type SheetProps<T extends ElementType> = { as?: T } & ComponentPropsWithoutRef<T>;

/** A sheet of dotted paper resting on the desk. */
export function Sheet<T extends ElementType = 'div'>({ as, className, ...rest }: SheetProps<T>) {
  const Component: ElementType = as ?? 'div';
  return <Component className={cx(styles.sheet, className)} {...rest} />;
}
