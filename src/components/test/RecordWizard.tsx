'use client';

import { useEffect, useRef, useState } from 'react';
import { Dialog, dialogStyles as ds } from '@/components/ui/Dialog';
import { PencilIcon, SparkIcon, TargetIcon } from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import type { MapDoc } from '@/lib/map/types';
import { currentRating, evidence, lastRatingAt } from '@/lib/test/logic';
import type { Outcome, TestEntry, TestRun } from '@/lib/test/types';
import type { ResultInput } from '@/lib/test/useTests';
import { useAssist } from '@/lib/test/useAssist';
import { RatingSlider } from './RatingSlider';
import { EvidenceList, OutcomeChoice, StepBar, useStepFocus } from './WizardParts';
import styles from './Wizard.module.css';

interface RecordWizardProps {
  doc: MapDoc;
  run: TestRun;
  test: TestEntry;
  onSave: (result: ResultInput) => void;
  onSkip: () => void;
  onClose: () => void;
}

/** The evidence this result adds, for the "Since your last rating" list. */
export function outcomeLine(outcome: Outcome | null): { against?: string; forIt?: string } | undefined {
  if (outcome === 'better') return { against: 'This test went better than predicted' };
  if (outcome === 'expected') return { forIt: 'This test went as predicted' };
  return undefined;
}

/**
 * Records a test in two steps:
 * 1. What happened, next to the prediction, and how it compared.
 * 2. What it tells you (with an optional question from the AI), then the rating, with the evidence beside it.
 */
export function RecordWizard({ doc, run, test, onSave, onSkip, onClose }: RecordWizardProps) {
  const was = currentRating(run);
  const [step, setStep] = useState(0);
  const [happened, setHappened] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [learned, setLearned] = useState('');
  const [rating, setRating] = useState(was);
  const root = useRef<HTMLDivElement>(null);
  const question = useAssist('question', doc, run.cardId);
  useStepFocus(root, step);

  useEffect(() => {
    if (step === 1 && happened.trim()) void question.run({ expect: test.plan.expect, happened: happened.trim() });
    // Only when the step changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  return (
    <Dialog
      className={styles.wizard}
      title={step === 0 ? 'What happened?' : 'What does it tell you?'}
      icon={step === 0 ? <PencilIcon size={22} /> : undefined}
      top={<StepBar index={step} count={2} onClose={onClose} />}
      onSubmit={() => {
        if (step === 0) {
          if (happened.trim()) setStep(1);
          return;
        }
        onSave({ happened: happened.trim(), learned: learned.trim(), outcome, rating });
        onClose();
      }}
      onClose={onClose}
      footer={
        <>
          {step === 0 ? (
            <button
              type="button"
              className={ds.quiet}
              onClick={() => {
                onSkip();
                onClose();
              }}
            >
              Didn’t run it
            </button>
          ) : (
            <button type="button" className={ds.quiet} onClick={() => setStep(0)}>
              Back
            </button>
          )}
          <span className={ds.grow} />
          <button type="submit" className={ds.primary} disabled={step === 0 && !happened.trim()}>
            {step === 0 ? 'Next' : 'Save result'}
          </button>
        </>
      }
    >
      <div ref={root} style={{ display: 'contents' }}>
        {step === 0 ? (
          <>
            {test.plan.expect ? (
              <div className={styles.expect}>
                <TargetIcon />
                <div>
                  <span>You predicted</span>
                  {test.plan.expect}
                </div>
              </div>
            ) : null}
            <textarea
              className={cx(ds.textarea, styles.big)}
              aria-label="What happened"
              rows={4}
              value={happened}
              placeholder="What did you do, and how did people respond?"
              onChange={(event) => setHappened(event.target.value)}
            />
            <div>
              <p className={styles.sub}>Compared with your prediction</p>
              <OutcomeChoice value={outcome} onChange={setOutcome} />
            </div>
          </>
        ) : (
          <>
            <div>
              <textarea
                className={cx(ds.textarea, styles.big)}
                aria-label="What it tells you"
                rows={3}
                value={learned}
                placeholder="What does this say about the assumption?"
                onChange={(event) => setLearned(event.target.value)}
              />
              {question.state.status === 'done' ? (
                <div className={styles.ask}>
                  <SparkIcon size={14} />
                  <div>
                    <b>A question to consider</b>
                    {question.state.value.question}
                  </div>
                </div>
              ) : null}
            </div>
            <EvidenceList evidence={evidence(run, lastRatingAt(run))} extra={outcomeLine(outcome)} />
            <RatingSlider label="How true does it feel now?" value={rating} was={was} onChange={setRating} />
          </>
        )}
      </div>
    </Dialog>
  );
}
