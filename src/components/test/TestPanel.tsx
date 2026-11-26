'use client';

import { useEffect, useMemo, useState } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { CalendarIcon, CheckCircleIcon, CloseIcon, MoreIcon, PlusIcon, StopIcon } from '@/components/ui/icons';
import { Menu } from '@/components/ui/Menu';
import { SheetHandle } from '@/components/ui/SheetHandle';
import { useSheetDrag } from '@/components/ui/useSheetDrag';
import { cx } from '@/lib/cx';
import { LAST_COLUMN } from '@/lib/map/columns';
import { downloadText } from '@/lib/map/download';
import { columnIds } from '@/lib/map/geometry';
import type { MapDoc } from '@/lib/map/types';
import { InfoTip } from '@/components/ui/InfoTip';
import {
  checkInCalendar,
  currentRating,
  evidence,
  feelsStuck,
  isCheckInDue,
  nextCheckIn,
  openTests,
  ratings,
  summarize,
} from '@/lib/test/logic';
import type { TestRun } from '@/lib/test/types';
import type { TestsState } from '@/lib/test/useTests';
import { CheckInDialog } from './CheckInDialog';
import { NoticeDialog } from './NoticeDialog';
import { PlanWizard } from './PlanWizard';
import { RatingSlider } from './RatingSlider';
import { RecordWizard } from './RecordWizard';
import { TestTimeline } from './TestTimeline';
import styles from './TestPanel.module.css';

type DialogState = { kind: 'notice' } | { kind: 'plan' } | { kind: 'record'; testId: string } | { kind: 'checkin' } | null;

interface TestPanelProps {
  doc: MapDoc;
  tests: TestsState;
  /** Preselect this assumption when starting (from a card's "Test this"). */
  startCardId: string | null;
  onShowCard: (id: string) => void;
  /** Close the panel and put the cursor in a card, to update it. */
  onEditCard: (id: string) => void;
  /** Rings an assumption and its chain on the map while hovered or focused; null where the map can't (phone). */
  onPreview: ((cardId: string | null) => void) | null;
  /** A check-in was saved (e.g. to suggest a backup). */
  onCheckedIn?: () => void;
  onClose: () => void;
}

const shortDate = (date: Date | string) => new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** A small line of the ratings over time. */
function Sparkline({ values }: { values: number[] }) {
  const w = 120;
  const h = 36;
  const x = (i: number) => (values.length === 1 ? w - 4 : 4 + (i * (w - 8)) / (values.length - 1));
  const y = (v: number) => h - 4 - (v / 100) * (h - 8);
  const points = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  return (
    <svg className={styles.spark} width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {values.length > 1 ? <polyline points={points} /> : null}
      <circle cx={x(values.length - 1)} cy={y(values.at(-1)!)} r={3.5} />
    </svg>
  );
}

function trend(run: TestRun): string {
  const now = currentRating(run);
  if (now === run.startRating) return 'Same as at the start';
  return `${now < run.startRating ? 'Down' : 'Up'} from ${run.startRating}`;
}

/**
 * The test loop beside the map (a bottom sheet on phones). Several assumptions can be
 * tested at once; tabs switch between them. Views: no assumptions yet → choose one and
 * start → a run in progress → wrap-up after finishing.
 */
export function TestPanel({
  doc,
  tests,
  startCardId,
  onShowCard,
  onEditCard,
  onPreview,
  onCheckedIn,
  onClose,
}: TestPanelProps) {
  // However the panel closes, stop any preview: a hovered card never gets its mouse-leave.
  useEffect(() => () => onPreview?.(null), [onPreview]);

  /** Hover and focus handlers that preview a card on the map. */
  const previewProps = (cardId: string) =>
    onPreview
      ? {
          onMouseEnter: () => onPreview(cardId),
          onMouseLeave: () => onPreview(null),
          onFocus: () => onPreview(cardId),
          onBlur: () => onPreview(null),
        }
      : {};
  const { runs, past } = tests;
  // The run on show, or 'new' to start testing another assumption. null shows the first run.
  const runOfCard = (cardId: string | null) => (cardId ? (runs.find((r) => r.cardId === cardId)?.id ?? 'new') : null);
  const [selected, setSelected] = useState<string | null>(() => runOfCard(startCardId));
  // Opening the panel from another card's "Test this" while it's open switches to that card.
  useEffect(() => {
    if (startCardId) setSelected(runOfCard(startCardId));
    // Only react to a new card, not to runs changing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startCardId]);
  const run = selected === 'new' ? null : (runs.find((r) => r.id === selected) ?? runs[0] ?? null);
  // On phones: a sheet you can drag between full, half and peek. Showing a card drops it to peek.
  const sheet = useSheetDrag<HTMLElement>({ detents: ['full', 'half', 'peek'], initial: 'full', onDismiss: onClose });
  const showCard = (id: string) => {
    sheet.setDetent('peek');
    onShowCard(id);
  };
  const [dialog, setDialog] = useState<DialogState>(null);
  const [finishedId, setFinishedId] = useState<string | null>(null);
  const assumptions = useMemo(
    () =>
      columnIds(doc.cards, LAST_COLUMN)
        .map((id) => doc.cards.find((card) => card.id === id)!)
        .filter((card) => card.text.trim()),
    [doc.cards],
  );
  const [chosen, setChosen] = useState<string | null>(startCardId);
  const [startRating, setStartRating] = useState(70);
  const [ratingInfoOpen, setRatingInfoOpen] = useState(false);
  const stats = run ? evidence(run) : null!;
  const textOf = (cardId: string) => doc.cards.find((c) => c.id === cardId)?.text.trim() ?? null;
  // Each assumption has at most one test in progress; only the others can be started.
  const untested = assumptions.filter((a) => !runs.some((r) => r.cardId === a.id));
  const pick = chosen && untested.some((a) => a.id === chosen) ? chosen : (untested[0]?.id ?? null);
  const finished = finishedId ? past.find((r) => r.id === finishedId) : undefined;

  const addToCalendar = (r: TestRun) =>
    downloadText(
      'stilltrue-check-in.ics',
      checkInCalendar(r, textOf(r.cardId) ?? 'Big assumption', `${window.location.origin}/map`),
      'text/calendar',
    );

  const header = (
    <header className={styles.header}>
      <div className={styles.heading}>
        <h2 className={styles.title}>Test</h2>
        {run && !finished ? (
          <span className={styles.meta}>
            Started {shortDate(run.startedAt)} · Next check-in {shortDate(nextCheckIn(run))}
          </span>
        ) : null}
      </div>
      {run ? (
        <IconButton label="Add weekly check-in to calendar" onClick={() => addToCalendar(run)}>
          <CalendarIcon />
        </IconButton>
      ) : null}
      {run ? (
        <Menu
          label="Test options"
          icon={<MoreIcon size={16} />}
          items={[
            {
              label: 'Check in now',
              icon: <CheckCircleIcon />,
              hint: isCheckInDue(run) ? 'Due' : `Due ${shortDate(nextCheckIn(run))}`,
              onSelect: () => setDialog({ kind: 'checkin' }),
            },
            {
              label: 'Stop testing',
              icon: <StopIcon />,
              divided: true,
              danger: true,
              onSelect: () => {
                if (window.confirm('Stop testing this assumption? Its history stays under Past tests.')) tests.stop(run.id);
              },
            },
          ]}
        />
      ) : null}
      <IconButton label="Close" onClick={sheet.dismiss}>
        <CloseIcon />
      </IconButton>
    </header>
  );

  const pastList = past.length ? (
    <section className={styles.past}>
      <h3 className={styles.label}>Past tests</h3>
      {past.map((r) => {
        const s = summarize(r);
        return (
          <div key={r.id} className={styles.pastItem}>
            <p>{textOf(r.cardId) ?? 'A deleted assumption'}</p>
            <span>
              {s.from} → <em>{s.to}</em> over {s.weeks} week{s.weeks === 1 ? '' : 's'} · {s.tests} test{s.tests === 1 ? '' : 's'}
            </span>
          </div>
        );
      })}
    </section>
  ) : null;

  let body;
  if (finished) {
    const s = summarize(finished);
    body = (
      <div className={styles.done}>
        <strong>
          {s.from} → <em>{s.to}</em> over {s.weeks} week{s.weeks === 1 ? '' : 's'}
        </strong>
        <p>
          {s.tests} test{s.tests === 1 ? '' : 's'}, {s.moments} moment{s.moments === 1 ? '' : 's'} noticed. The map still
          shows the old assumption. Update it so the map stays true.
        </p>
        <div className={styles.actions}>
          {textOf(finished.cardId) !== null ? (
            <button type="button" className={styles.primary} onClick={() => onEditCard(finished.cardId)}>
              Update the map
            </button>
          ) : null}
          <button
            type="button"
            className={styles.secondary}
            onClick={() => {
              setFinishedId(null);
              setSelected(null);
            }}
          >
            {runs.length ? 'Back to your tests' : 'Test another'}
          </button>
        </div>
      </div>
    );
  } else if (run) {
    const text = textOf(run.cardId);
    const due = isCheckInDue(run);
    body = (
      <>
        <div>
          <div className={styles.labelRow}>
            <h3 className={styles.label}>Big assumption</h3>
            {untested.length ? (
              <button type="button" className={styles.another} onClick={() => setSelected('new')}>
                <PlusIcon size={10} />
                Test another
              </button>
            ) : null}
          </div>
          {text !== null ? (
            <button
              type="button"
              className={styles.assumption}
              title="Show on map"
              onClick={() => showCard(run.cardId)}
              {...previewProps(run.cardId)}
            >
              {text}
            </button>
          ) : (
            <p className={styles.missing}>This card was deleted from the map. Undo to bring it back, or stop testing.</p>
          )}
        </div>

        <div className={styles.beliefCard}>
          <div className={styles.belief}>
            <div>
              <strong>{currentRating(run)}</strong>
              <small>How true it feels</small>
            </div>
            <div className={styles.trend}>
              <Sparkline values={ratings(run).map((r) => r.value)} />
              <small>{trend(run)}</small>
            </div>
            <span className={styles.beliefInfo}>
              <InfoTip
                label="About this rating"
                open={ratingInfoOpen}
                onToggle={() => setRatingInfoOpen((o) => !o)}
                onClose={() => setRatingInfoOpen(false)}
              >
                Always your own rating. Evidence is shown beside it and when you rate, but never changes it.
              </InfoTip>
            </span>
          </div>
          {run.events.length ? (
            <div className={styles.stats}>
              <div>
                <b>
                  <i className={styles.dotFor} />
                  {stats.forIt.showedUp}
                </b>
                <span>Showed up</span>
              </div>
              <div>
                <b>
                  <i className={styles.dotCounter} />
                  {stats.against.counter}
                </b>
                <span>Counterexamples</span>
              </div>
              <div>
                <b>
                  <i className={styles.dotTest} />
                  {stats.against.better}
                </b>
                <span>Tests went better</span>
              </div>
            </div>
          ) : null}
        </div>

        {feelsStuck(run) ? (
          <div className={styles.gapNote}>Evidence leans against it, but it still feels true. That gap is normal.</div>
        ) : null}

        {due ? (
          <div className={styles.due} role="status">
            <b aria-hidden="true" />
            <span>Weekly check-in is due.</span>
            <button type="button" onClick={() => setDialog({ kind: 'checkin' })}>
              Check in
            </button>
          </div>
        ) : null}

        <div className={styles.actionBar}>
          <button type="button" className={styles.primary} onClick={() => setDialog({ kind: 'notice' })}>
            <PlusIcon size={13} />
            Noticed it
          </button>
          <button type="button" className={styles.secondary} onClick={() => setDialog({ kind: 'plan' })}>
            Plan a test
          </button>
        </div>

        <TestTimeline
          run={run}
          onRecord={(testId) => setDialog({ kind: 'record', testId })}
          onRemove={(eventId) => tests.removeEvent(run.id, eventId)}
        />
      </>
    );
  } else if (assumptions.length > 0 && untested.length === 0) {
    body = <p className={styles.empty}>Every big assumption on the map is already being tested.</p>;
  } else if (assumptions.length === 0) {
    body = (
      <>
        <p className={styles.empty}>No big assumptions yet. Add one to the map first, then test it here.</p>
        {pastList}
      </>
    );
  } else {
    body = (
      <>
        {untested.length > 1 ? (
          <fieldset className={styles.pick}>
            <legend className={styles.question}>
              {runs.length
                ? 'Which assumption do you want to test alongside?'
                : 'Which assumption, if it turned out false, would change the most?'}
            </legend>
            {untested.map((card) => (
              <label key={card.id} className={styles.option} {...previewProps(card.id)}>
                <input type="radio" name="assumption" checked={pick === card.id} onChange={() => setChosen(card.id)} />
                <span>{card.text}</span>
              </label>
            ))}
          </fieldset>
        ) : (
          <div {...previewProps(untested[0].id)}>
            <h3 className={styles.label}>Big assumption</h3>
            <p className={styles.assumptionText}>{untested[0].text}</p>
          </div>
        )}
        <RatingSlider label="How true does it feel today?" value={startRating} onChange={setStartRating} />
        <div>
          <button
            type="button"
            className={styles.primary}
            disabled={!pick}
            onClick={() => pick && setSelected(tests.start(pick, startRating))}
          >
            Start noticing
          </button>
        </div>
        {pastList}
      </>
    );
  }

  const recordTest = dialog?.kind === 'record' && run ? openTests(run).find((t) => t.id === dialog.testId) : undefined;

  // Tabs for the assumptions under test. Shown when there's more than one, or while starting another.
  const tabs =
    !finished && (runs.length > 1 || (runs.length > 0 && !run)) ? (
      <div className={styles.runTabs} role="tablist" aria-label="Assumptions under test">
        {runs.map((r) => (
          <button
            key={r.id}
            type="button"
            role="tab"
            aria-selected={run?.id === r.id}
            className={styles.runTab}
            title={textOf(r.cardId) ?? undefined}
            onClick={() => setSelected(r.id)}
            {...previewProps(r.cardId)}
          >
            {isCheckInDue(r) ? <i className={styles.runDue} aria-label="Check-in due" /> : null}
            <span>{textOf(r.cardId) || 'A deleted assumption'}</span>
          </button>
        ))}
        {!run ? (
          <span role="tab" aria-selected="true" className={styles.runTab}>
            <PlusIcon size={10} />
            <span>New test</span>
          </span>
        ) : null}
      </div>
    ) : null;

  return (
    <aside ref={sheet.sheetRef} className={styles.panel} style={sheet.style} aria-label="Test">
      <div className={styles.grab} {...sheet.grabProps}>
        <SheetHandle />
        {header}
      </div>
      {tabs}
      <div className={cx(styles.body, run && !finished && styles.withBar)}>{body}</div>

      {dialog?.kind === 'notice' && run ? (
        <NoticeDialog onSave={(kind, text) => tests.logMoment(run.id, kind, text)} onClose={() => setDialog(null)} />
      ) : null}
      {dialog?.kind === 'plan' && run ? (
        <PlanWizard doc={doc} cardId={run.cardId} onSave={(plan) => tests.planTest(run.id, plan)} onClose={() => setDialog(null)} />
      ) : null}
      {recordTest && run ? (
        <RecordWizard
          doc={doc}
          run={run}
          test={recordTest}
          onSave={(result) => tests.recordResult(run.id, recordTest.id, result)}
          onSkip={() => tests.skipTest(run.id, recordTest.id)}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'checkin' && run ? (
        <CheckInDialog
          doc={doc}
          run={run}
          assumption={textOf(run.cardId) ?? ''}
          onFinish={(input) => {
            tests.checkIn(run.id, input);
            onCheckedIn?.();
            if (input.next === 'done') setFinishedId(run.id);
            // Opening the plan dialog right after this one closes.
            if (input.next === 'bigger') requestAnimationFrame(() => setDialog({ kind: 'plan' }));
          }}
          onClose={() => setDialog((d) => (d?.kind === 'checkin' ? null : d))}
        />
      ) : null}
    </aside>
  );
}
