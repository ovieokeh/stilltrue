'use client';

import { useEffect, useRef, useState } from 'react';
import { Dialog, dialogStyles as ds } from '@/components/ui/Dialog';
import { CalendarIcon, CheckIcon, FlaskIcon, SparkIcon, TargetIcon } from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import type { MapDoc } from '@/lib/map/types';
import type { TestPlan } from '@/lib/test/types';
import { useAssist } from '@/lib/test/useAssist';
import { DateTimeField, formatWhen } from './DateTimeField';
import { DraftedTag, StepBar, useStepFocus } from './WizardParts';
import styles from './Wizard.module.css';

interface PlanWizardProps {
  doc: MapDoc;
  /** The big assumption being tested. */
  cardId: string;
  onSave: (plan: TestPlan) => void;
  onClose: () => void;
}

const PLAIN_CHECKS = [
  'Safe: nothing you can’t afford to lose',
  'Modest: doable this week',
  'Something you do, not just think',
  'You’re collecting data, not proving yourself',
];

const TIMES = [
  { key: 'morning', label: 'Morning', hour: 9 },
  { key: 'midday', label: 'Midday', hour: 12 },
  { key: 'afternoon', label: 'Afternoon', hour: 15 },
  { key: 'evening', label: 'Evening', hour: 18 },
] as const;

type DayKey = 'a' | 'b' | 'c' | 'pick';
type TimeKey = (typeof TIMES)[number]['key'] | 'other';

function dayFromToday(days: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d;
}

/** Three quick days: tomorrow, the day after (by name), and next Monday (or a week out if Monday is that close). */
function quickDays(): Array<{ key: DayKey; label: string; date: Date }> {
  const toMonday = ((1 - new Date().getDay() + 7) % 7) || 7;
  const inTwo = dayFromToday(2);
  const third = toMonday > 2 ? { label: 'Next Monday', days: toMonday } : { label: 'In a week', days: 7 };
  return [
    { key: 'a', label: 'Tomorrow', date: dayFromToday(1) },
    { key: 'b', label: inTwo.toLocaleDateString(undefined, { weekday: 'long' }), date: inTwo },
    { key: 'c', label: third.label, date: dayFromToday(third.days) },
  ];
}

const shortDay = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

/**
 * Plans one test in four short steps: what, the prediction (with a check), when, and a review.
 * AI help is optional: ideas on request, a drafted prediction, and a SMART check. Without a key,
 * each step still works, with a plain checklist in place of the check.
 */
export function PlanWizard({ doc, cardId, onSave, onClose }: PlanWizardProps) {
  const [step, setStep] = useState(0);
  const [plan, setPlan] = useState<TestPlan>({ action: '', when: null, cue: '', expect: '' });
  const [drafted, setDrafted] = useState(false);
  const [day, setDay] = useState<DayKey | null>(null);
  const [time, setTime] = useState<TimeKey | null>(null);
  const [checkedFor, setCheckedFor] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const ideas = useAssist('ideas', doc, cardId);
  const predict = useAssist('predict', doc, cardId);
  const check = useAssist('check', doc, cardId);
  const days = useState(quickDays)[0];
  useStepFocus(root, step);

  const update = (patch: Partial<TestPlan>) => setPlan((p) => ({ ...p, ...patch }));
  const checkKey = `${plan.action}\n${plan.expect}`;

  const runCheck = (action: string, expect: string) => {
    setCheckedFor(`${action}\n${expect}`);
    void check.run({ action, expect });
  };

  // What's on screen now, for answers that arrive later. Step -1 means the wizard closed.
  const live = useRef({ step, action: plan.action });
  useEffect(() => {
    live.current = { step, action: plan.action };
  });
  useEffect(() => () => void (live.current.step = -1), []);

  // Entering step 2: draft the prediction if it's empty, then check the test.
  useEffect(() => {
    if (step !== 1) return;
    const action = plan.action.trim();
    if (!plan.expect.trim()) {
      void predict.run({ action }).then((result) => {
        // Drop a draft for a step or action the user has since left.
        if (live.current.step !== 1 || live.current.action.trim() !== action) return;
        const expect = result?.expect.trim() ?? '';
        if (expect) {
          setPlan((p) => (p.expect.trim() ? p : { ...p, expect }));
          setDrafted(true);
        }
        runCheck(action, expect);
      });
    } else if (checkedFor !== checkKey) {
      runCheck(action, plan.expect.trim());
    }
    // Leaving the step stops a draft still in progress.
    return predict.reset;
    // Only when the step changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const setWhen = (nextDay: DayKey | null, nextTime: TimeKey | null) => {
    setDay(nextDay);
    setTime(nextTime);
    const quick = days.find((d) => d.key === nextDay);
    const slot = TIMES.find((t) => t.key === nextTime);
    if (!quick) return;
    const date = new Date(quick.date);
    date.setHours(slot?.hour ?? TIMES[0].hour, 0, 0, 0);
    update({ when: date.toISOString() });
  };

  const next = () => {
    if (step === 0 && !plan.action.trim()) return;
    if (step < 3) setStep(step + 1);
    else {
      onSave({ action: plan.action.trim(), when: plan.when, cue: plan.cue.trim(), expect: plan.expect.trim() });
      onClose();
    }
  };

  const titles = [
    'What will you try?',
    'If the assumption is true, what happens?',
    'When will you try it?',
    'Your test',
  ];
  const icons = [<FlaskIcon key="f" size={22} />, <TargetIcon key="t" size={22} />, <CalendarIcon key="c" size={22} />, <CheckIcon key="k" size={22} />];

  return (
    <Dialog
      className={styles.wizard}
      title={titles[step]}
      subtitle={step === 0 ? 'One small thing your assumption says you shouldn’t do.' : undefined}
      icon={icons[step]}
      top={<StepBar index={Math.min(step, 2)} count={3} label={step === 3 ? 'Ready' : undefined} onClose={onClose} />}
      onSubmit={next}
      onClose={onClose}
      footer={
        <>
          {step === 0 ? (
            <button type="button" className={ds.quiet} onClick={onClose}>
              Cancel
            </button>
          ) : (
            <button type="button" className={ds.quiet} onClick={() => setStep(step - 1)}>
              Back
            </button>
          )}
          <span className={ds.grow} />
          <button type="submit" className={ds.primary} disabled={step === 0 && !plan.action.trim()}>
            {step === 2 ? 'Review' : step === 3 ? 'Save test' : 'Next'}
          </button>
        </>
      }
    >
      <div ref={root} style={{ display: 'contents' }}>
        {step === 0 ? (
          <>
            <textarea
              className={cx(ds.textarea, styles.big)}
              aria-label="What you’ll try"
              rows={3}
              value={plan.action}
              placeholder="Something small you’d usually avoid…"
              onChange={(event) => update({ action: event.target.value })}
            />
            <div>
              {ideas.state.status === 'idle' ? (
                <button type="button" className={styles.suggest} onClick={() => void ideas.run()}>
                  <SparkIcon size={13} />
                  Suggest ideas
                </button>
              ) : null}
              {ideas.state.status === 'loading' ? (
                <>
                  <div className={styles.skeleton} />
                  <div className={styles.skeleton} style={{ opacity: 0.7 }} />
                  <div className={styles.skeleton} style={{ opacity: 0.45 }} />
                </>
              ) : null}
              {ideas.state.status === 'done' ? (
                <>
                  <div className={styles.ideasHead}>
                    <SparkIcon size={13} />
                    Ideas from your map
                    <button type="button" className={styles.link} onClick={() => void ideas.run()}>
                      More ideas
                    </button>
                  </div>
                  {ideas.state.value.ideas.slice(0, 3).map((idea) => (
                    <button
                      key={idea.action}
                      type="button"
                      className={styles.idea}
                      aria-pressed={plan.action === idea.action}
                      onClick={() => update({ action: idea.action })}
                    >
                      <span>
                        {idea.action}
                        <small>{idea.note}</small>
                      </span>
                    </button>
                  ))}
                </>
              ) : null}
              {ideas.state.status === 'error' ? (
                <p className={styles.quietNote}>
                  {ideas.state.noKey ? (
                    'Add an API key in AI settings for ideas.'
                  ) : (
                    <>
                      Couldn’t get ideas.{' '}
                      <button type="button" onClick={() => void ideas.run()}>
                        Try again
                      </button>
                    </>
                  )}
                </p>
              ) : null}
            </div>
          </>
        ) : null}

        {step === 1 ? (
          <>
            <div>
              <textarea
                className={cx(ds.textarea, styles.big)}
                aria-label="What would happen if the assumption were true"
                rows={3}
                value={plan.expect}
                disabled={predict.state.status === 'loading'}
                placeholder={predict.state.status === 'loading' ? 'Drafting…' : 'What would happen, if the assumption were true?'}
                onChange={(event) => {
                  setDrafted(false);
                  update({ expect: event.target.value });
                }}
              />
              {drafted ? <DraftedTag>Drafted from your assumption. Edit freely.</DraftedTag> : null}
            </div>
            <div className={styles.check} aria-live="polite">
              <h3>
                <SparkIcon size={14} />
                Is it a good test?
                {check.state.status === 'done' && checkedFor !== checkKey ? (
                  <button type="button" className={styles.link} onClick={() => runCheck(plan.action.trim(), plan.expect.trim())}>
                    Check again
                  </button>
                ) : null}
              </h3>
              {check.state.status === 'loading' || predict.state.status === 'loading' ? (
                <p className={styles.quietNote}>Checking your test…</p>
              ) : null}
              {check.state.status === 'done'
                ? check.state.value.notes.slice(0, 3).map((note) => (
                    <div key={note.text} className={styles.note}>
                      <span className={cx(styles.noteIcon, note.tone === 'ok' ? styles.ok : styles.warn)} aria-hidden="true">
                        {note.tone === 'ok' ? '✓' : '!'}
                      </span>
                      <div>
                        {note.text}
                        {note.fix && note.fix.action !== plan.action ? (
                          <>
                            <br />
                            <button
                              type="button"
                              className={styles.fix}
                              onClick={() => {
                                update({ action: note.fix!.action });
                                runCheck(note.fix!.action, plan.expect.trim());
                              }}
                            >
                              {note.fix.label}
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  ))
                : null}
              {check.state.status === 'error' && check.state.noKey ? (
                <div className={styles.plain}>
                  {PLAIN_CHECKS.map((text) => (
                    <label key={text}>
                      <input type="checkbox" />
                      {text}
                    </label>
                  ))}
                </div>
              ) : null}
              {check.state.status === 'error' && !check.state.noKey ? (
                <p className={styles.quietNote}>
                  Couldn’t check the test.{' '}
                  <button type="button" onClick={() => runCheck(plan.action.trim(), plan.expect.trim())}>
                    Try again
                  </button>
                </p>
              ) : null}
            </div>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <div className={styles.chips}>
              {days.map((d) => (
                <button key={d.key} type="button" className={styles.chip} aria-pressed={day === d.key} onClick={() => setWhen(d.key, time)}>
                  {d.label}
                  <small>{shortDay(d.date)}</small>
                </button>
              ))}
              <button
                type="button"
                className={cx(styles.chip, styles.dashed)}
                aria-pressed={day === 'pick'}
                onClick={() => {
                  setDay('pick');
                  setTime('other');
                }}
              >
                Pick a date…
                <small>{day === 'pick' && plan.when ? shortDay(new Date(plan.when)) : 'Opens a calendar'}</small>
              </button>
            </div>
            {day && day !== 'pick' ? (
              <div>
                <p className={styles.sub}>Time</p>
                <div className={styles.times}>
                  {TIMES.map((t) => (
                    <button key={t.key} type="button" aria-pressed={time === t.key} onClick={() => setWhen(day, t.key)}>
                      {t.label}
                    </button>
                  ))}
                  <button type="button" aria-pressed={time === 'other'} onClick={() => setTime('other')}>
                    Other…
                  </button>
                </div>
              </div>
            ) : null}
            {day === 'pick' || time === 'other' ? (
              <DateTimeField id="plan-when" value={plan.when} onChange={(when) => update({ when })} />
            ) : null}
            <div>
              <p className={styles.sub}>
                Tie it to a moment<em>optional</em>
              </p>
              <input
                className={ds.input}
                aria-label="Tie it to a moment"
                value={plan.cue}
                placeholder="Right after a meeting, say"
                onChange={(event) => update({ cue: event.target.value })}
              />
            </div>
          </>
        ) : null}

        {step === 3 ? (
          <div className={styles.summary}>
            <div className={styles.summaryRow}>
              <FlaskIcon />
              <div>
                <span>I’ll try</span>
                {plan.action}
              </div>
              <button type="button" className={styles.edit} onClick={() => setStep(0)}>
                Edit
              </button>
            </div>
            <div className={styles.summaryRow}>
              <TargetIcon />
              <div>
                <span>If it’s true</span>
                {plan.expect || <span className={styles.empty}>No prediction</span>}
              </div>
              <button type="button" className={styles.edit} onClick={() => setStep(1)}>
                Edit
              </button>
            </div>
            <div className={styles.summaryRow}>
              <CalendarIcon />
              <div>
                <span>When</span>
                {plan.when ? formatWhen(plan.when) : <span className={styles.empty}>No time set</span>}
                {plan.cue ? `, ${plan.cue}` : ''}
              </div>
              <button type="button" className={styles.edit} onClick={() => setStep(2)}>
                Edit
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
