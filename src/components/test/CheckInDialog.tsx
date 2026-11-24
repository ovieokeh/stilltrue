'use client';

import { useRef, useState } from 'react';
import { Dialog, dialogStyles as ds } from '@/components/ui/Dialog';
import { CheckCircleIcon, EyeIcon, FlaskIcon } from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { currentRating, evidence, lastRatingAt, momentsSinceCheckIn, openTests, weekNumber } from '@/lib/test/logic';
import type { Moment, NextStep, Outcome, TestRun } from '@/lib/test/types';
import type { CheckInInput } from '@/lib/test/useTests';
import { RatingSlider } from './RatingSlider';
import { outcomeLine } from './RecordWizard';
import { MomentTag } from './TestTimeline';
import { EvidenceList, OutcomeChoice, StepBar, useStepFocus } from './WizardParts';
import forms from './TestForms.module.css';
import styles from './Wizard.module.css';

interface CheckInDialogProps {
  run: TestRun;
  assumption: string;
  onFinish: (input: CheckInInput) => void;
  onClose: () => void;
}

type Step = 'notice' | 'test' | 'rate';

const NEXT: Array<{ value: NextStep; label: string }> = [
  { value: 'bigger', label: 'Plan a bigger test' },
  { value: 'notice', label: 'Keep noticing' },
  { value: 'done', label: 'It no longer holds me' },
];

/**
 * The weekly check-in, in two or three short steps:
 * 1. Did it show up? (this week's moments, plus room for one more)
 * 2. Did you run your test? (only when one is open)
 * 3. How true does it feel now, with the evidence beside it, and what next?
 * Everything is saved together when you finish.
 */
export function CheckInDialog({ run, assumption, onFinish, onClose }: CheckInDialogProps) {
  const test = openTests(run)[0] ?? null;
  const steps: Step[] = test ? ['notice', 'test', 'rate'] : ['notice', 'rate'];
  const was = currentRating(run);
  const moments = momentsSinceCheckIn(run);

  const [index, setIndex] = useState(0);
  const [extra, setExtra] = useState<{ kind: Moment['kind']; text: string }>({ kind: 'noticed', text: '' });
  const [ran, setRan] = useState(true);
  const [happened, setHappened] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [rating, setRating] = useState(was);
  const [next, setNext] = useState<NextStep>(test ? 'bigger' : 'notice');
  const root = useRef<HTMLDivElement>(null);
  useStepFocus(root, index);

  const step = steps[index];
  const last = index === steps.length - 1;
  const result = test && ran && happened.trim() ? { testId: test.id, happened: happened.trim(), learned: '', outcome, rating } : null;

  // What's been logged since the last rating, plus anything entered in this check-in.
  const base = evidence(run, lastRatingAt(run));
  const since = {
    ...base,
    forIt: { ...base.forIt, showedUp: base.forIt.showedUp + (extra.text.trim() && extra.kind === 'noticed' ? 1 : 0) },
    against: { ...base.against, counter: base.against.counter + (extra.text.trim() && extra.kind === 'counter' ? 1 : 0) },
  };

  const titles: Record<Step, string> = {
    notice: 'Did it show up this week?',
    test: 'Did you run your test?',
    rate: 'How true does it feel now?',
  };
  const icons: Record<Step, React.ReactNode> = {
    notice: <EyeIcon size={22} />,
    test: <FlaskIcon size={22} />,
    rate: <CheckCircleIcon size={22} />,
  };

  return (
    <Dialog
      className={styles.wizard}
      title={titles[step]}
      subtitle={step === 'notice' ? assumption : undefined}
      icon={icons[step]}
      top={<StepBar index={index} count={steps.length} label={`Week ${weekNumber(run)} check-in`} onClose={onClose} />}
      onSubmit={() => {
        if (!last) {
          setIndex(index + 1);
          return;
        }
        onFinish({ moment: extra.text.trim() ? extra : null, result, rating, next });
        onClose();
      }}
      onClose={onClose}
      footer={
        <>
          {index === 0 ? (
            <button type="button" className={ds.quiet} onClick={onClose}>
              Later
            </button>
          ) : (
            <button type="button" className={ds.quiet} onClick={() => setIndex(index - 1)}>
              Back
            </button>
          )}
          <span className={ds.grow} />
          <button type="submit" className={ds.primary}>
            {last ? 'Finish' : 'Next'}
          </button>
        </>
      }
    >
      <div ref={root} style={{ display: 'contents' }}>
        {step === 'notice' ? (
          <>
            {moments.length ? (
              <ul className={forms.list}>
                {moments.map((m) => (
                  <li key={m.id}>
                    <MomentTag moment={m} />
                    {m.text}
                  </li>
                ))}
              </ul>
            ) : null}
            <div className={ds.segmented} role="group" aria-label="Kind of moment">
              <button type="button" aria-pressed={extra.kind === 'noticed'} onClick={() => setExtra({ ...extra, kind: 'noticed' })}>
                It showed up
              </button>
              <button type="button" aria-pressed={extra.kind === 'counter'} onClick={() => setExtra({ ...extra, kind: 'counter' })}>
                Counterexample
              </button>
            </div>
            <textarea
              className={cx(ds.textarea, styles.big)}
              aria-label="Anything else you noticed"
              rows={3}
              value={extra.text}
              placeholder={moments.length ? 'Anything else?' : 'Anything you noticed this week?'}
              onChange={(event) => setExtra({ ...extra, text: event.target.value })}
            />
          </>
        ) : null}

        {step === 'test' && test ? (
          <>
            <p className={ds.quote}>{test.plan.action}</p>
            <div className={ds.segmented} role="group" aria-label="Did you run it?">
              <button type="button" aria-pressed={ran} onClick={() => setRan(true)}>
                Yes
              </button>
              <button type="button" aria-pressed={!ran} onClick={() => setRan(false)}>
                Not yet
              </button>
            </div>
            {ran ? (
              <>
                <textarea
                  className={cx(ds.textarea, styles.big)}
                  aria-label="What happened"
                  rows={3}
                  value={happened}
                  placeholder="What happened?"
                  onChange={(event) => setHappened(event.target.value)}
                />
                <OutcomeChoice value={outcome} onChange={setOutcome} />
              </>
            ) : null}
          </>
        ) : null}

        {step === 'rate' ? (
          <>
            <EvidenceList evidence={since} extra={result ? outcomeLine(outcome) : undefined} />
            <RatingSlider label="Rate it from 0 to 100" value={rating} was={was} onChange={setRating} />
            <fieldset className={forms.choices}>
              <legend className={ds.label} style={{ marginBottom: 8 }}>
                What next?
              </legend>
              {NEXT.map((option) => (
                <label key={option.value} className={forms.choice}>
                  <input type="radio" name="next" checked={next === option.value} onChange={() => setNext(option.value)} />
                  <span>{option.label}</span>
                </label>
              ))}
            </fieldset>
          </>
        ) : null}
      </div>
    </Dialog>
  );
}
