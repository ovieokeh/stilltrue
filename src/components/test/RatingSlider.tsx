'use client';

import { useId, type CSSProperties } from 'react';
import styles from './RatingSlider.module.css';

interface RatingSliderProps {
  label: string;
  value: number;
  /** The previous rating, marked on the track. */
  was?: number;
  onChange: (value: number) => void;
}

/** "How true does it feel?" from 0 to 100, in steps of 5. A native range input, styled. */
export function RatingSlider({ label, value, was, onChange }: RatingSliderProps) {
  const id = useId();
  return (
    <div className={styles.slider}>
      <div className={styles.top}>
        <label htmlFor={id} className={styles.label}>
          {label}
        </label>
        <output htmlFor={id} className={styles.value}>
          {value}
        </output>
      </div>
      <div className={styles.track} style={{ '--value': `${value}%` } as CSSProperties}>
        {was !== undefined ? <span className={styles.was} style={{ left: `${was}%` }} aria-hidden="true" /> : null}
        <input
          id={id}
          type="range"
          min={0}
          max={100}
          step={5}
          value={value}
          aria-valuetext={`${value} out of 100`}
          onChange={(event) => onChange(Number(event.target.value))}
        />
      </div>
      <div className={styles.ends} aria-hidden="true">
        <span>Not at all</span>
        {was !== undefined ? <span>Last time {was}</span> : null}
        <span>Completely</span>
      </div>
    </div>
  );
}
