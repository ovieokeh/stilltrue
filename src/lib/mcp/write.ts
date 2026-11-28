import { z } from 'zod';
import { LAST_COLUMN } from '../map/columns';
import type { MapAction } from '../map/reducer';
import type { MapDoc } from '../map/types';
import { checkInAction, logMomentAction, planTestAction, recordResultAction, startTestAction } from '../test/actions';
import { isTest, openTests, runFor } from '../test/logic';
import type { TestRun } from '../test/types';
import { labels, type ToolDef } from './tools';

const quote = (value: string) => `“${value.length > 60 ? `${value.slice(0, 59)}…` : value.trim()}”`;

/**
 * StillTrue's write tools: the test loop, saved from a conversation.
 * Each turns its arguments into the same map action the app would make (see test/actions.ts).
 * They never touch the map's cards: what goes on the map stays the person's call, in the app.
 */

const ASK = ' Ask before saving, and use their words.';
const assumption = { type: 'string', description: 'The big assumption’s label from get_map, e.g. "A1".' };
const rating = { type: 'integer', minimum: 0, maximum: 100, description: 'How true it feels now, 0–100, as they said it.' };

export const WRITE_TOOLS: ToolDef[] = [
  {
    name: 'start_test',
    title: 'Start testing an assumption',
    description: 'Start testing a big assumption they have chosen, with how true it feels now.' + ASK,
    inputSchema: { type: 'object', properties: { assumption, rating }, required: ['assumption', 'rating'], additionalProperties: false },
  },
  {
    name: 'log_moment',
    title: 'Log a moment',
    description:
      'Save a moment they noticed: the assumption showed up, or a counterexample where it didn’t hold.' + ASK,
    inputSchema: {
      type: 'object',
      properties: {
        assumption,
        kind: { type: 'string', enum: ['showed_up', 'counterexample'] },
        text: { type: 'string', description: 'What happened, in a sentence or two.' },
      },
      required: ['assumption', 'kind', 'text'],
      additionalProperties: false,
    },
  },
  {
    name: 'plan_test',
    title: 'Plan a test',
    description: 'Save a small, safe test they have decided to run, and what they’d expect if the assumption were true.' + ASK,
    inputSchema: {
      type: 'object',
      properties: {
        assumption,
        action: { type: 'string', description: 'What they’ll do.' },
        expect: { type: 'string', description: 'What they’d expect to happen if the assumption were true.' },
        when: { type: 'string', description: 'Optional: when, as an ISO date (2026-12-01) or date-time.' },
        cue: { type: 'string', description: 'Optional: an event to anchor it to, e.g. "after the Monday standup".' },
      },
      required: ['assumption', 'action', 'expect'],
      additionalProperties: false,
    },
  },
  {
    name: 'record_result',
    title: 'Record a test result',
    description:
      'Save what happened in a test, what they learned, how it compared with the prediction, and how true the assumption feels now. ' +
      'Records the oldest planned test unless `test` names one (e.g. "T2" from get_tests). ' +
      'If nothing was planned, pass `action` (and `expect`) to save the test and its result together.' +
      ASK,
    inputSchema: {
      type: 'object',
      properties: {
        assumption,
        happened: { type: 'string', description: 'What actually happened.' },
        learned: { type: 'string', description: 'What they make of it.' },
        outcome: { type: 'string', enum: ['better', 'expected', 'mixed'], description: 'Compared with the prediction.' },
        rating,
        test: { type: 'string', description: 'Optional: which planned test, e.g. "T2".' },
        action: { type: 'string', description: 'Only when nothing was planned: what they did.' },
        expect: { type: 'string', description: 'Only when nothing was planned: what they expected.' },
      },
      required: ['assumption', 'happened', 'learned', 'outcome', 'rating'],
      additionalProperties: false,
    },
  },
  {
    name: 'check_in',
    title: 'Weekly check-in',
    description:
      'Save the weekly check-in: how true the assumption feels now, and what’s next. ' +
      '"bigger" means a bigger test, "notice" means keep noticing, "done" means it no longer holds them and ends the test.' +
      ASK,
    inputSchema: {
      type: 'object',
      properties: { assumption, rating, next: { type: 'string', enum: ['bigger', 'notice', 'done'] } },
      required: ['assumption', 'rating', 'next'],
      additionalProperties: false,
    },
  },
];

export const isWriteTool = (name: string) => WRITE_TOOLS.some((tool) => tool.name === name);

const text = z.string().trim().min(1).max(2000);
const score = z.number().int().min(0).max(100);
const schemas = {
  start_test: z.object({ assumption: z.string(), rating: score }),
  log_moment: z.object({ assumption: z.string(), kind: z.enum(['showed_up', 'counterexample']), text }),
  plan_test: z.object({
    assumption: z.string(),
    action: text,
    expect: text,
    when: z.string().optional(),
    cue: z.string().max(300).optional(),
  }),
  record_result: z.object({
    assumption: z.string(),
    happened: text,
    learned: text,
    outcome: z.enum(['better', 'expected', 'mixed']),
    rating: score,
    test: z.string().optional(),
    action: z.string().max(2000).optional(),
    expect: z.string().max(2000).optional(),
  }),
  check_in: z.object({ assumption: z.string(), rating: score, next: z.enum(['bigger', 'notice', 'done']) }),
};

/** A date like 2026-12-01 becomes midday UTC, so it reads as that day in any time zone. */
function toWhen(value: string | undefined): string | null | 'invalid' {
  if (!value?.trim()) return null;
  const input = /^\d{4}-\d{2}-\d{2}$/.test(value.trim()) ? `${value.trim()}T12:00:00Z` : value.trim();
  const date = new Date(input);
  return Number.isNaN(date.getTime()) ? 'invalid' : date.toISOString();
}

export type WritePlan = { action: MapAction; saved: string } | { error: string };

/** Turns a write tool call into the map action to apply, with a line saying what was saved. */
export function planWrite(name: string, args: Record<string, unknown>, doc: MapDoc, now: Date): WritePlan {
  const schema = schemas[name as keyof typeof schemas];
  if (!schema) return { error: `Unknown tool: ${name}` };
  const parsed = schema.safeParse(args);
  if (!parsed.success) {
    return { error: `Those arguments don’t fit: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}` };
  }
  const input = parsed.data as Record<string, unknown> & { assumption: string };
  const at = now.toISOString();

  // Find the assumption by its label (A1) or id.
  const label = labels(doc);
  const wanted = input.assumption.trim();
  const card = doc.cards.find(
    (c) => c.col === LAST_COLUMN && (label.get(c.id) === wanted.toUpperCase() || c.id === wanted),
  );
  if (!card) return { error: `No big assumption called ${wanted}. Labels are in get_map (A1, A2, …).` };
  // The label with the card's words, so the assistant can name it in plain words when it replies.
  const tag = `${label.get(card.id)!} ${quote(card.text)}`;
  const run = runFor(doc, card.id);

  if (name === 'start_test') {
    if (run) return { error: `${tag} is already being tested.` };
    const rating = input.rating as number;
    return { action: startTestAction(card.id, rating, at).action, saved: `Started testing ${tag}, at ${rating}.` };
  }
  if (!run) return { error: `${tag} isn’t being tested yet. Start it with start_test, with how true it feels now.` };

  switch (name) {
    case 'log_moment': {
      const kind = input.kind === 'counterexample' ? 'counter' : 'noticed';
      return {
        action: logMomentAction(run.id, kind, input.text as string, at),
        saved: `Logged a ${kind === 'counter' ? 'counterexample' : 'moment it showed up'} for ${tag}.`,
      };
    }
    case 'plan_test': {
      const when = toWhen(input.when as string | undefined);
      if (when === 'invalid') return { error: 'That date isn’t one I can read. Use 2026-12-01 or a full date-time.' };
      const plan = { action: input.action as string, expect: input.expect as string, when, cue: (input.cue as string | undefined)?.trim() ?? '' };
      return {
        action: planTestAction(run.id, plan, at).action,
        saved: `Planned a test for ${tag}${when ? ` on ${when.slice(0, 10)}` : ''}.`,
      };
    }
    case 'record_result':
      return recordResult(run, input, tag, at);
    default: {
      const next = input.next as 'bigger' | 'notice' | 'done';
      return {
        action: checkInAction(run.id, { moment: null, result: null, rating: input.rating as number, next }, at),
        saved: `Checked in on ${tag}: ${input.rating}, ${next === 'done' ? 'and finished the test' : next === 'bigger' ? 'next a bigger test' : 'keep noticing'}.`,
      };
    }
  }
}

function recordResult(run: TestRun, input: Record<string, unknown>, name: string, at: string): WritePlan {
  const result = {
    happened: input.happened as string,
    learned: input.learned as string,
    outcome: input.outcome as 'better' | 'expected' | 'mixed',
    rating: input.rating as number,
  };
  const all = run.events.filter(isTest);
  const ref = (input.test as string | undefined)?.trim().toUpperCase();
  const target = ref ? all[Number(ref.replace(/^T/, '')) - 1] : openTests(run)[0];
  if (ref && !target) return { error: `${name} has no test ${ref}. get_tests lists them (T1, T2, …).` };
  if (target && (target.result || target.skipped)) return { error: `${ref} already has a result.` };

  if (!target) {
    const action = (input.action as string | undefined)?.trim();
    if (!action) return { error: `${name} has no planned test. Pass \`action\` (what they did) to save the test and result together.` };
    const planned = planTestAction(run.id, { action, expect: (input.expect as string | undefined)?.trim() ?? '', when: null, cue: '' }, at);
    return {
      action: { type: 'batch', actions: [planned.action, recordResultAction(run.id, planned.testId, result, at)] },
      saved: `Saved the test and its result for ${name}: ${result.outcome}, now at ${result.rating}.`,
    };
  }
  return {
    action: recordResultAction(run.id, target.id, result, at),
    saved: `Recorded the result for ${name}: ${result.outcome}, now at ${result.rating}.`,
  };
}
