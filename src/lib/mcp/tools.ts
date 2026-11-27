import { COLUMNS, LAST_COLUMN } from '../map/columns';
import { columnIds, lineage } from '../map/geometry';
import type { MapCard, MapDoc } from '../map/types';
import {
  activeRuns,
  currentRating,
  evidence,
  feelsStuck,
  isCheckIn,
  isCheckInDue,
  isTest,
  momentsSinceCheckIn,
  nextCheckIn,
  openTests,
  pastRuns,
  ratings,
  summarize,
  weekNumber,
} from '../test/logic';
import type { TestRun } from '../test/types';
import { method } from './method';

/**
 * StillTrue's read tools. Each returns plain text written for an assistant to read. (Write tools: write.ts.)
 * Cards get short labels by lane and order (G1, I2, W1, C1, A1) so the text stays readable.
 */

export interface ToolDef {
  name: string;
  title: string;
  description: string;
  inputSchema: { type: 'object'; properties: Record<string, unknown>; required?: string[]; additionalProperties: false };
}

const noInput = { type: 'object' as const, properties: {}, additionalProperties: false as const };

export const TOOLS: ToolDef[] = [
  {
    name: 'stilltrue_guide',
    title: 'How to guide with StillTrue',
    description:
      'Call this first in any conversation about the person’s beliefs, habits, big assumptions, tests or check-ins. ' +
      'Returns how to guide them (the Immunity to Change method as StillTrue uses it) and what is due right now.',
    inputSchema: noInput,
  },
  {
    name: 'get_map',
    title: 'Read the map',
    description:
      'The person’s Immunity to Change map: goal, what they do instead, worries, hidden commitments and big assumptions, ' +
      'with how the cards connect and the chain behind each big assumption.',
    inputSchema: noInput,
  },
  {
    name: 'get_tests',
    title: 'Read the tests',
    description:
      'The big assumptions being tested: ratings over time (0–100, how true it feels), evidence, planned and recorded tests, ' +
      'moments noticed since the last check-in, and finished tests.',
    inputSchema: {
      type: 'object',
      properties: {
        assumption: { type: 'string', description: 'Optional: one assumption’s label (e.g. "A1"), to see only its test.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'whats_next',
    title: 'What’s due',
    description: 'What is due or worth doing next: check-ins, tests to record or coming up, and gaps in the map.',
    inputSchema: noInput,
  },
];

const LETTERS = ['G', 'I', 'W', 'C', 'A'];
const day = (iso: string) => iso.slice(0, 10);
const quote = (card: MapCard | undefined) => (card ? `“${card.text.trim() || COLUMNS[card.col].placeholder}”` : '(missing card)');

/** Short labels for every card: lane letter plus position, e.g. W2. */
export function labels(doc: MapDoc): Map<string, string> {
  const result = new Map<string, string>();
  COLUMNS.forEach((_, col) => columnIds(doc.cards, col).forEach((id, i) => result.set(id, `${LETTERS[col]}${i + 1}`)));
  return result;
}

const daysBetween = (from: Date, to: Date) => Math.round((to.getTime() - from.getTime()) / 86_400_000);

export function mapText(doc: MapDoc): string {
  const label = labels(doc);
  const byId = new Map(doc.cards.map((card) => [card.id, card]));
  const lines = [`# Map: “${doc.title.trim() || 'Untitled map'}”`];

  COLUMNS.forEach((column, col) => {
    const ids = columnIds(doc.cards, col);
    lines.push('', `## ${column.label}`);
    if (!ids.length) lines.push('(empty)');
    for (const id of ids) {
      const from = doc.links.filter((link) => link.to === id).map((link) => label.get(link.from));
      const to = doc.links.filter((link) => link.from === id).map((link) => label.get(link.to));
      const links = [from.length ? `from ${from.join(', ')}` : '', to.length ? `to ${to.join(', ')}` : ''].filter(Boolean);
      lines.push(`- ${label.get(id)}: ${quote(byId.get(id))}${links.length ? ` (${links.join('; ')})` : ''}`);
    }
  });

  if (doc.coach?.notes) lines.push('', '## Their coaching notes', doc.coach.notes);

  const assumptions = columnIds(doc.cards, LAST_COLUMN);
  if (assumptions.length) {
    lines.push('', '## The chain behind each big assumption');
    for (const id of assumptions) {
      const chain = lineage(doc.links, id).cards;
      const inLane = (col: number) =>
        columnIds(doc.cards, col)
          .filter((other) => chain.has(other))
          .map((other) => label.get(other));
      const parts = [3, 2, 1, 0]
        .map((col) => [COLUMNS[col].label.toLowerCase(), inLane(col)] as const)
        .filter(([, list]) => list.length)
        .map(([name, list]) => `${name} ${list.join(', ')}`);
      lines.push(`- ${label.get(id)} connects to ${parts.length ? parts.join('; ') : 'nothing yet'}.`);
    }
  }
  return lines.join('\n');
}

function runText(doc: MapDoc, run: TestRun, now: Date): string {
  const label = labels(doc);
  const card = doc.cards.find((c) => c.id === run.cardId);
  const all = ratings(run);
  const ev = evidence(run);
  const due = nextCheckIn(run);
  const lines = [
    `## Testing ${label.get(run.cardId) ?? '?'}: ${quote(card)}`,
    `Started ${day(run.startedAt)} (week ${weekNumber(run, now)}). Rating now ${currentRating(run)}, started at ${run.startRating}.`,
    `Ratings: ${all.map((r) => `${r.value} (${day(r.at)})`).join(' → ')}`,
    isCheckInDue(run, now)
      ? `Weekly check-in: due since ${day(due.toISOString())}.`
      : `Next weekly check-in: ${day(due.toISOString())} (in ${daysBetween(now, due)} days).`,
    `Evidence: showed up ${ev.forIt.showedUp}, tests as predicted ${ev.forIt.asPredicted}; ` +
      `counterexamples ${ev.against.counter}, tests better than predicted ${ev.against.better}; mixed ${ev.mixed}.`,
  ];
  if (feelsStuck(run)) {
    lines.push('Note: the evidence leans against the assumption, but the rating hasn’t moved. That gap is normal; explore it gently.');
  }

  // Tests are labelled T1, T2… in the order they were planned, for record_result.
  const allTests = run.events.filter(isTest);
  const tag = (id: string) => `T${allTests.findIndex((test) => test.id === id) + 1}`;
  const open = openTests(run);
  if (open.length) {
    lines.push('', 'Planned tests, not recorded yet:');
    for (const test of open) {
      const when = test.plan.when ? `for ${day(test.plan.when)}` : 'no date';
      const cue = test.plan.cue ? `; cue: ${test.plan.cue}` : '';
      const expect = test.plan.expect ? ` If the assumption were true, expected: “${test.plan.expect}”` : '';
      lines.push(`- ${tag(test.id)}, ${when}: “${test.plan.action}”${cue}.${expect}`);
    }
  }
  const done = run.events.filter(isTest).filter((test) => test.result);
  if (done.length) {
    lines.push('', 'Recorded tests:');
    for (const test of done) {
      const r = test.result!;
      lines.push(
        `- ${tag(test.id)}, ${day(r.at)}: did “${test.plan.action}”. Happened: “${r.happened}”. Learned: “${r.learned}”.` +
          ` Outcome: ${r.outcome ?? 'not said'}. Rating after: ${r.rating}.`,
      );
    }
  }
  const moments = momentsSinceCheckIn(run);
  if (moments.length) {
    lines.push('', 'Moments noticed since the last check-in:');
    for (const m of moments) lines.push(`- ${day(m.at)} ${m.kind === 'counter' ? 'counterexample' : 'it showed up'}: “${m.text}”`);
  }
  const checkIns = run.events.filter(isCheckIn);
  if (checkIns.length) {
    lines.push('', `Check-ins: ${checkIns.map((c) => `${day(c.at)} rated ${c.rating}, next: ${c.next}`).join('; ')}`);
  }
  return lines.join('\n');
}

export function testsText(doc: MapDoc, now: Date, assumption?: string): string {
  const label = labels(doc);
  const wanted = assumption?.trim().toUpperCase();
  const matches = (run: TestRun) => !wanted || label.get(run.cardId) === wanted || run.cardId === assumption;
  const runs = activeRuns(doc).filter(matches);
  const past = pastRuns(doc).filter(matches);
  if (!runs.length && !past.length) {
    return wanted ? `No test found for ${wanted}.` : 'No big assumption is being tested yet.';
  }
  const parts = runs.map((run) => runText(doc, run, now));
  if (past.length) {
    parts.push(
      '## Finished tests\n' +
        past
          .map((run) => {
            const s = summarize(run, now);
            const card = doc.cards.find((c) => c.id === run.cardId);
            return `- ${label.get(run.cardId) ?? '?'} ${quote(card)}: ${s.from} → ${s.to} over ${s.weeks} weeks, ${s.tests} tests, ${s.moments} moments.`;
          })
          .join('\n'),
    );
  }
  return parts.join('\n\n');
}

export function nextText(doc: MapDoc, now: Date): string {
  const label = labels(doc);
  const items: string[] = [];
  const runs = activeRuns(doc);

  for (const run of runs) {
    const name = label.get(run.cardId) ?? '?';
    const due = nextCheckIn(run);
    if (isCheckInDue(run, now)) items.push(`Weekly check-in for ${name} is due (since ${day(due.toISOString())}).`);
    for (const test of openTests(run)) {
      if (!test.plan.when) continue;
      const days = daysBetween(now, new Date(test.plan.when));
      if (days < 0) items.push(`A test for ${name} was planned for ${day(test.plan.when)} and isn’t recorded: “${test.plan.action}”.`);
      else if (days <= 3) items.push(`A test for ${name} is coming up on ${day(test.plan.when)}: “${test.plan.action}”.`);
    }
    if (!run.events.some(isTest) && weekNumber(run, now) >= 2) {
      items.push(`${name} has been noticed for a while with no test planned. A small, safe test could be the next step, when they’re ready.`);
    }
  }

  const assumptions = columnIds(doc.cards, LAST_COLUMN);
  if (!runs.length) {
    if (assumptions.length) items.push(`No big assumption is being tested. Candidates: ${assumptions.map((id) => label.get(id)).join(', ')}.`);
    else items.push('The map has no big assumption yet.');
  }
  const empty = COLUMNS.filter((_, col) => !columnIds(doc.cards, col).length).map((column) => column.label);
  if (empty.length) items.push(`Empty lanes: ${empty.join(', ')}.`);
  const loose = doc.cards.filter(
    (card) => card.col < LAST_COLUMN && card.text.trim() && !doc.links.some((link) => link.from === card.id),
  );
  if (loose.length) items.push(`Cards not linked to the next lane yet: ${loose.map((card) => label.get(card.id)).join(', ')}.`);

  return items.length ? items.map((item) => `- ${item}`).join('\n') : '- Nothing is due.';
}

/** Their own coaching notes, put first so they shape the tone. The method's rules still hold. */
export function coachingText(doc: MapDoc): string {
  const notes = doc.coach?.notes?.trim();
  if (!notes) return '';
  return (
    `# How they want to be coached (their words)\n${notes}\n\n` +
    'Follow this for tone, pacing and style; it takes precedence over the default voice below. ' +
    'The method and its rules still apply: never choose a rating for them, save only with their go-ahead, and step out of the method if they are in distress.\n\n'
  );
}

export interface ToolContext {
  now: Date;
  /** Where the person edits the map, for the guide's "add it in StillTrue" line. */
  mapUrl: string;
}

/** Runs a tool. `doc` is null when nothing has been synced yet. */
export function callTool(
  name: string,
  args: Record<string, unknown>,
  doc: MapDoc | null,
  ctx: ToolContext,
): { text: string; isError: boolean } {
  if (!TOOLS.some((tool) => tool.name === name)) return { text: `Unknown tool: ${name}`, isError: true };
  if (!doc) {
    const empty = 'Their map hasn’t been synced to StillTrue yet. Ask them to open StillTrue and connect an assistant from the ⋯ menu.';
    return name === 'stilltrue_guide' ? { text: `${method(ctx.mapUrl)}\n\n# Where they are now\n${empty}`, isError: false } : { text: empty, isError: true };
  }
  switch (name) {
    case 'stilltrue_guide':
      return { text: `${coachingText(doc)}${method(ctx.mapUrl)}\n\n# Where they are now\n${nextText(doc, ctx.now)}`, isError: false };
    case 'get_map':
      return { text: mapText(doc), isError: false };
    case 'get_tests':
      return { text: testsText(doc, ctx.now, typeof args.assumption === 'string' ? args.assumption : undefined), isError: false };
    default:
      return { text: nextText(doc, ctx.now), isError: false };
  }
}
