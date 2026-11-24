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

/** The evidence this result adds, for the "Since your last rating" list. */
export function outcomeLine(outcome: Outcome | null): { against?: string; forIt?: string } | undefined {
  if (outcome === 'better') return { against: 'This test went better than predicted' };
  if (outcome === 'expected') return { forIt: 'This test went as predicted' };
  return undefined;
}

/** The fields of a result, filled in by the record wizard or the check-in. */
export interface ResultDraft {
  happened: string;
  outcome: Outcome | null;
  learned: string;
}

export const EMPTY_RESULT: ResultDraft = { happened: '', outcome: null, learned: '' };

interface FieldsProps {
  draft: ResultDraft;
  onChange: (patch: Partial<ResultDraft>) => void;
}

/** Recording, first part: what happened, next to the prediction, and how it compared. */
export function HappenedFields({ test, draft, onChange }: FieldsProps & { test: TestEntry }) {
  return (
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
        value={draft.happened}
        placeholder="What did you do, and how did people respond?"
        onChange={(event) => onChange({ happened: event.target.value })}
      />
      <div>
        <p className={styles.sub}>Compared with your prediction</p>
        <OutcomeChoice value={draft.outcome} onChange={(outcome) => onChange({ outcome })} />
      </div>
    </>
  );
}

/** Recording, second part: what the result tells you, with an optional question from the AI. */
export function LearnedField({ draft, onChange, question }: FieldsProps & { question: string | null }) {
  return (
    <div>
      <textarea
        className={cx(ds.textarea, styles.big)}
        aria-label="What it tells you"
        rows={3}
        value={draft.learned}
        placeholder="What does this say about the assumption?"
        onChange={(event) => onChange({ learned: event.target.value })}
      />
      {question ? (
        <div className={styles.ask}>
          <SparkIcon size={14} />
          <div>
            <b>A question to consider</b>
            {question}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Asks the AI for one reflection question each time `active` turns on. Null until one arrives. */
export function useReflection(doc: MapDoc, cardId: string, expect: string, happened: string, active: boolean) {
  const question = useAssist('question', doc, cardId);
  useEffect(() => {
    if (active && happened.trim()) void question.run({ expect, happened: happened.trim() });
    // Only when the step opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  return question.state.status === 'done' ? question.state.value.question : null;
}

interface RecordWizardProps {
  doc: MapDoc;
  run: TestRun;
  test: TestEntry;
  onSave: (result: ResultInput) => void;
  onSkip: () => void;
  onClose: () => void;
}

/**
 * Records a test in two steps:
 * 1. What happened, next to the prediction, and how it compared.
 * 2. What it tells you (with an optional question from the AI), then the rating, with the evidence beside it.
 * The weekly check-in reuses both parts for an open test.
 */
export function RecordWizard({ doc, run, test, onSave, onSkip, onClose }: RecordWizardProps) {
  const was = currentRating(run);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<ResultDraft>(EMPTY_RESULT);
  const [rating, setRating] = useState(was);
  const root = useRef<HTMLDivElement>(null);
  const question = useReflection(doc, run.cardId, test.plan.expect, draft.happened, step === 1);
  const change = (patch: Partial<ResultDraft>) => setDraft((d) => ({ ...d, ...patch }));
  useStepFocus(root, step);

  return (
    <Dialog
      className={styles.wizard}
      title={step === 0 ? 'What happened?' : 'What does it tell you?'}
      icon={step === 0 ? <PencilIcon size={22} /> : undefined}
      top={<StepBar index={step} count={2} onClose={onClose} />}
      onSubmit={() => {
        if (step === 0) {
          if (draft.happened.trim()) setStep(1);
          return;
        }
        onSave({ happened: draft.happened.trim(), learned: draft.learned.trim(), outcome: draft.outcome, rating });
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
          <button type="submit" className={ds.primary} disabled={step === 0 && !draft.happened.trim()}>
            {step === 0 ? 'Next' : 'Save result'}
          </button>
        </>
      }
    >
      <div ref={root} style={{ display: 'contents' }}>
        {step === 0 ? (
          <HappenedFields test={test} draft={draft} onChange={change} />
        ) : (
          <>
            <LearnedField draft={draft} onChange={change} question={question} />
            <EvidenceList evidence={evidence(run, lastRatingAt(run))} extra={outcomeLine(draft.outcome)} />
            <RatingSlider label="How true does it feel now?" value={rating} was={was} onChange={setRating} />
          </>
        )}
      </div>
    </Dialog>
  );
}
