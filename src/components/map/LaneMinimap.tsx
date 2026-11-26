'use client';

import { useRef, type PointerEvent } from 'react';
import { COLUMNS } from '@/lib/map/columns';
import styles from './LaneMinimap.module.css';

interface LaneMinimapProps {
  start: number;
  count: number;
  onShow: (col: number) => void;
}

/**
 * Five short bars under the board: the lanes, with the visible ones in ink.
 * With a mouse, hovering a bar slides the window to that lane (scrub across to browse).
 * With touch, drag a finger along the bars to do the same.
 * Tapping or clicking a bar works too, as does the keyboard.
 */
export function LaneMinimap({ start, count, onShow }: LaneMinimapProps) {
  const nav = useRef<HTMLElement>(null);
  const scrub = useRef<{ pointerId: number; col: number } | null>(null);

  /** The bar under x, or the nearest end when the finger runs past the bars. */
  const colAt = (x: number) => {
    const bars = nav.current?.querySelectorAll('button') ?? [];
    let col = 0;
    bars.forEach((bar, i) => {
      if (x >= bar.getBoundingClientRect().left) col = i;
    });
    return col;
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === 'mouse') return;
    const col = colAt(event.clientX);
    scrub.current = { pointerId: event.pointerId, col };
    event.currentTarget.setPointerCapture(event.pointerId);
    onShow(col);
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const s = scrub.current;
    if (!s || event.pointerId !== s.pointerId) return;
    const col = colAt(event.clientX);
    if (col === s.col) return;
    s.col = col;
    onShow(col);
  };

  const endScrub = () => {
    scrub.current = null;
  };

  return (
    <nav
      ref={nav}
      className={styles.minimap}
      aria-label="Lanes"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endScrub}
      onPointerCancel={endScrub}
    >
      {COLUMNS.map((column, col) => {
        const visible = col >= start && col < start + count;
        return (
          <button
            key={column.key}
            type="button"
            className={styles.segment}
            aria-label={`Show ${column.label}`}
            aria-current={visible ? 'true' : undefined}
            title={column.label}
            onClick={() => onShow(col)}
            onPointerEnter={(event) => {
              if (event.pointerType === 'mouse') onShow(col);
            }}
          >
            <i />
          </button>
        );
      })}
    </nav>
  );
}
