import type { CheckIn, Moment, TestEntry, TestEvent, TestRun } from './types';

const str = (v: unknown): v is string => typeof v === 'string';
const rating = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 100;
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';

function cleanEvent(value: unknown): TestEvent | null {
  if (!obj(value) || !str(value.id) || !str(value.at)) return null;
  const { id, at } = value;
  if (value.type === 'moment') {
    if (!str(value.text) || (value.kind !== 'noticed' && value.kind !== 'counter')) return null;
    return { id, type: 'moment', kind: value.kind, at, text: value.text } satisfies Moment;
  }
  if (value.type === 'checkin') {
    if (!rating(value.rating) || !['bigger', 'notice', 'done'].includes(value.next as string)) return null;
    return { id, type: 'checkin', at, rating: value.rating, next: value.next as CheckIn['next'] };
  }
  if (value.type === 'test') {
    const plan = value.plan;
    if (!obj(plan) || !str(plan.action)) return null;
    const result = value.result;
    const cleanResult =
      obj(result) && str(result.at) && rating(result.rating)
        ? {
            at: result.at,
            happened: str(result.happened) ? result.happened : '',
            learned: str(result.learned) ? result.learned : '',
            outcome: (['better', 'expected', 'mixed'] as const).find((o) => o === result.outcome) ?? null,
            rating: result.rating,
          }
        : null;
    return {
      id,
      type: 'test',
      at,
      plan: {
        action: plan.action,
        when: str(plan.when) ? plan.when : null,
        cue: str(plan.cue) ? plan.cue : '',
        expect: str(plan.expect) ? plan.expect : '',
      },
      result: cleanResult,
      skipped: value.skipped === true,
    } satisfies TestEntry;
  }
  return null;
}

/**
 * Keeps the readable test runs from saved or imported data, field by field.
 * Unknown fields and unreadable events are dropped rather than failing the whole map.
 */
export function cleanRuns(value: unknown, cardIds: ReadonlySet<string>): TestRun[] {
  if (!Array.isArray(value)) return [];
  const runs: TestRun[] = [];
  for (const run of value) {
    if (!obj(run) || !str(run.id) || !str(run.cardId) || !str(run.startedAt) || !rating(run.startRating)) continue;
    // A run whose card is gone is kept only if it has ended; an orphaned active run is ended.
    const events = Array.isArray(run.events) ? run.events.map(cleanEvent).filter((e): e is TestEvent => !!e) : [];
    const cleaned: TestRun = {
      id: run.id,
      cardId: run.cardId,
      startedAt: run.startedAt,
      startRating: run.startRating,
      events,
      endedAt: str(run.endedAt) && run.endedAt ? run.endedAt : null,
    };
    if (!cleaned.endedAt && !cardIds.has(cleaned.cardId)) cleaned.endedAt = lastActivity(cleaned);
    runs.push(cleaned);
  }
  // At most one active run per assumption: keep the newest.
  const active = runs.filter((r) => !r.endedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const seen = new Set<string>();
  for (const r of active) {
    if (seen.has(r.cardId)) r.endedAt = lastActivity(r);
    seen.add(r.cardId);
  }
  return runs;
}

/** When a run last had anything logged: its latest event or result, or its start. */
function lastActivity(run: TestRun): string {
  const times = run.events.flatMap((e) => (e.type === 'test' && e.result ? [e.at, e.result.at] : [e.at]));
  return [run.startedAt, ...times].reduce((latest, at) => (at > latest ? at : latest));
}
