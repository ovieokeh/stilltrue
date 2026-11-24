'use client';

import { IconButton } from '@/components/ui/IconButton';
import { CloseIcon } from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { ratings, weekNumber } from '@/lib/test/logic';
import type { CheckIn, Moment, TestEntry, TestRun } from '@/lib/test/types';
import { formatWhen } from './DateTimeField';
import styles from './TestTimeline.module.css';

const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

const NEXT_LABEL: Record<CheckIn['next'], string> = {
  bigger: 'plan a bigger test',
  notice: 'keep noticing',
  done: 'it no longer holds',
};

export function MomentTag({ moment }: { moment: Moment }) {
  return moment.kind === 'counter' ? (
    <span className={cx(styles.tag, styles.counterTag)}>Counterexample</span>
  ) : (
    <span className={styles.tag}>Noticed</span>
  );
}

interface TestTimelineProps {
  run: TestRun;
  onRecord: (testId: string) => void;
  onRemove: (eventId: string) => void;
}

/** Everything logged for a run, newest first, ending with when it started. */
export function TestTimeline({ run, onRecord, onRemove }: TestTimelineProps) {
  const history = ratings(run);
  /** The rating just before a result, for "70 → 55". */
  const before = (at: string) => [...history].reverse().find((r) => r.at < at)?.value ?? run.startRating;
  const events = [...run.events].reverse();

  const remove = (id: string, what: string) => (
    <IconButton label={`Remove ${what}`} size="sm" className={styles.remove} onClick={() => onRemove(id)}>
      <CloseIcon size={12} />
    </IconButton>
  );

  const test = (t: TestEntry) => {
    const open = !t.result && !t.skipped;
    const when = t.plan.when ? formatWhen(t.plan.when) : null;
    return (
      <li key={t.id} className={cx(styles.event, styles.isTest)}>
        <div className={styles.meta}>
          {open ? `Planned${when ? ` · ${when}` : ''}` : shortDate(t.result?.at ?? t.at)}
          <span className={cx(styles.tag, styles.testTag)}>{t.skipped ? 'Not run' : 'Test'}</span>
          {remove(t.id, 'test')}
        </div>
        <div className={cx(styles.test, open && styles.open, t.skipped && styles.skipped)}>
          <p>{t.plan.action}</p>
          {open && t.plan.cue ? (
            <div className={styles.row}>
              <span>Cue</span>
              {t.plan.cue}
            </div>
          ) : null}
          {open && t.plan.expect ? (
            <div className={styles.row}>
              <span>Expect</span>
              {t.plan.expect}
            </div>
          ) : null}
          {t.result ? (
            <>
              {t.result.happened ? (
                <div className={styles.row}>
                  <span>Happened</span>
                  {t.result.happened}
                </div>
              ) : null}
              {t.result.learned ? (
                <div className={styles.row}>
                  <span>Learned</span>
                  {t.result.learned}
                </div>
              ) : null}
              <span className={styles.shift}>
                How true <b>{before(t.result.at)} → {t.result.rating}</b>
              </span>
            </>
          ) : null}
          {open ? (
            <div>
              <button type="button" className={styles.record} onClick={() => onRecord(t.id)}>
                Record result
              </button>
            </div>
          ) : null}
        </div>
      </li>
    );
  };

  return (
    <ol className={styles.timeline}>
      {events.map((event) => {
        if (event.type === 'test') return test(event);
        if (event.type === 'moment') {
          return (
            <li key={event.id} className={cx(styles.event, event.kind === 'counter' && styles.isCounter)}>
              <div className={styles.meta}>
                {shortDate(event.at)} <MomentTag moment={event} />
                {remove(event.id, 'moment')}
              </div>
              <p className={styles.text}>{event.text}</p>
            </li>
          );
        }
        return (
          <li key={event.id} className={styles.event}>
            <div className={styles.meta}>
              {shortDate(event.at)}
              <span className={cx(styles.tag, styles.outlineTag)}>
                Check-in · week {weekNumber(run, new Date(event.at))}
              </span>
              {remove(event.id, 'check-in')}
            </div>
            <p className={styles.text}>
              Rated {event.rating}. Next: {NEXT_LABEL[event.next]}.
            </p>
          </li>
        );
      })}
      <li className={styles.event}>
        <div className={styles.meta}>
          {shortDate(run.startedAt)} <span className={cx(styles.tag, styles.outlineTag)}>Started</span>
        </div>
        <p className={styles.text}>Rated {run.startRating}.</p>
      </li>
    </ol>
  );
}
