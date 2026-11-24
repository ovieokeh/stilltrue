'use client';

import { useEffect, type RefObject } from 'react';
import { CloseIcon, SparkIcon } from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import type { Evidence } from '@/lib/test/logic';
import type { Outcome } from '@/lib/test/types';
import styles from './Wizard.module.css';

/** Step bars, "Step 2 of 3", and a close button, above a wizard's title. */
export function StepBar({ index, count, label, onClose }: { index: number; count: number; label?: string; onClose: () => void }) {
  return (
    <div className={styles.stepBar}>
      {Array.from({ length: count }, (_, i) => (
        <i key={i} data-on={i <= index || undefined} />
      ))}
      <span>{label ?? `Step ${index + 1} of ${count}`}</span>
      <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>
        <CloseIcon />
      </button>
    </div>
  );
}

/** Moves focus to the first text field when a wizard changes step. */
export function useStepFocus(root: RefObject<HTMLElement | null>, step: unknown) {
  useEffect(() => {
    root.current?.closest('dialog')?.querySelector<HTMLElement>('textarea, input[type="text"], input:not([type])')?.focus();
  }, [root, step]);
}

/** A labeled AI draft, so it's never mistaken for the user's own words. */
export function DraftedTag({ children }: { children: string }) {
  return (
    <span className={styles.drafted}>
      <SparkIcon size={12} />
      {children}
    </span>
  );
}

const OUTCOMES: Array<{ value: Outcome; label: string }> = [
  { value: 'better', label: 'Better than predicted' },
  { value: 'expected', label: 'As predicted' },
  { value: 'mixed', label: 'Mixed' },
];

/** How the result compared with the prediction. Counts toward the evidence shown beside the rating. */
export function OutcomeChoice({ value, onChange }: { value: Outcome | null; onChange: (value: Outcome | null) => void }) {
  return (
    <div className={styles.outcome} role="group" aria-label="Compared with your prediction">
      {OUTCOMES.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(value === o.value ? null : o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

/** "Since your last rating": what's been logged, sorted into evidence against and for the assumption. */
export function EvidenceList({ evidence, extra }: { evidence: Evidence; extra?: { against?: string; forIt?: string } }) {
  const against = [
    extra?.against,
    evidence.against.better ? plural(evidence.against.better, 'test went better than predicted', 'tests went better than predicted') : null,
    evidence.against.counter ? plural(evidence.against.counter, 'counterexample', 'counterexamples') : null,
  ].filter((t): t is string => !!t);
  const forIt = [
    extra?.forIt,
    evidence.forIt.showedUp ? `It showed up ${evidence.forIt.showedUp === 1 ? 'once' : `${evidence.forIt.showedUp} times`}` : null,
    evidence.forIt.asPredicted ? plural(evidence.forIt.asPredicted, 'test went as predicted', 'tests went as predicted') : null,
  ].filter((t): t is string => !!t);

  return (
    <div className={styles.since}>
      <h3>Since your last rating</h3>
      {against.length + forIt.length === 0 ? <p className={styles.none}>Nothing logged.</p> : null}
      <ul>
        {against.map((t) => (
          <li key={t}>
            <i className={cx(styles.dir, styles.against)} aria-label="Against the assumption">
              ↓
            </i>
            {t}
          </li>
        ))}
        {forIt.map((t) => (
          <li key={t}>
            <i className={styles.dir} aria-label="For the assumption">
              ↑
            </i>
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}
