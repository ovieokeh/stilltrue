import { z } from 'zod';
import { createId } from '../id';
import { COLUMNS, LAST_COLUMN } from '../map/columns';
import { columnIds } from '../map/geometry';
import { canLink, type MapAction } from '../map/reducer';
import { MAX_COACH_NOTES } from '../map/storage';
import type { MapDoc } from '../map/types';
import { labels, type ToolDef } from './tools';

/**
 * Map editing for assistants: cards, links and the title. Every change is a version on the server,
 * so anything here can be seen in the history and undone with restore_version.
 */

const LANES = COLUMNS.map((column) => column.key) as [string, ...string[]];
const ASK = ' Use their words, read it back, and ask before saving.';
const card = { type: 'string', description: 'The card’s label from get_map, e.g. "W2".' };
const cardText = { type: 'string', description: 'The card’s text, in their words.' };

export const EDIT_TOOLS: ToolDef[] = [
  {
    name: 'add_card',
    title: 'Add a card',
    description:
      'Add a card to a lane: goal, instead, worries, commitments or assumptions. ' +
      'Optionally link it to cards in the lane before (link_from) and the lane after (link_to), by label.' +
      ASK,
    inputSchema: {
      type: 'object',
      properties: {
        lane: { type: 'string', enum: LANES },
        text: cardText,
        link_from: { type: 'array', items: { type: 'string' }, description: 'Labels in the lane before, e.g. ["I1"].' },
        link_to: { type: 'array', items: { type: 'string' }, description: 'Labels in the lane after, e.g. ["C2"].' },
      },
      required: ['lane', 'text'],
      additionalProperties: false,
    },
  },
  {
    name: 'edit_card',
    title: 'Edit a card',
    description: 'Change a card’s text, for example to make it more concrete or truer to them.' + ASK,
    inputSchema: { type: 'object', properties: { card, text: cardText }, required: ['card', 'text'], additionalProperties: false },
  },
  {
    name: 'remove_card',
    title: 'Remove a card',
    description:
      'Remove a card and its links. A big assumption with tests can’t be removed here. Labels after it in the lane shift up, so read get_map again afterwards.' +
      ' Only when they ask for it.',
    inputSchema: { type: 'object', properties: { card }, required: ['card'], additionalProperties: false },
  },
  {
    name: 'link_cards',
    title: 'Link two cards',
    description: 'Link a card to one in the next lane to the right, e.g. a behavior (I1) to the worry behind it (W2).' + ASK,
    inputSchema: {
      type: 'object',
      properties: { from: card, to: { type: 'string', description: 'A label in the next lane, e.g. "W2".' } },
      required: ['from', 'to'],
      additionalProperties: false,
    },
  },
  {
    name: 'unlink_cards',
    title: 'Unlink two cards',
    description: 'Remove the link between two cards.' + ASK,
    inputSchema: { type: 'object', properties: { from: card, to: card }, required: ['from', 'to'], additionalProperties: false },
  },
  {
    name: 'set_coaching_notes',
    title: 'Save how they want to be coached',
    description:
      'Save how they want assistants to coach them (tone, pacing, what to call out), so every future conversation starts that way. ' +
      'Replaces the current notes: include anything from get_map’s coaching notes they want to keep. Empty text clears them.' +
      ASK,
    inputSchema: {
      type: 'object',
      properties: { notes: { type: 'string', description: `A few sentences in their words, up to ${MAX_COACH_NOTES} characters.` } },
      required: ['notes'],
      additionalProperties: false,
    },
  },
  {
    name: 'rename_map',
    title: 'Rename the map',
    description: 'Change the map’s title.' + ASK,
    inputSchema: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'], additionalProperties: false },
  },
];

export const isEditTool = (name: string) => EDIT_TOOLS.some((tool) => tool.name === name);

const text = z.string().trim().min(1).max(1000);
const schemas = {
  add_card: z.object({
    lane: z.enum(LANES),
    text,
    link_from: z.array(z.string()).max(20).optional(),
    link_to: z.array(z.string()).max(20).optional(),
  }),
  edit_card: z.object({ card: z.string(), text }),
  remove_card: z.object({ card: z.string() }),
  link_cards: z.object({ from: z.string(), to: z.string() }),
  unlink_cards: z.object({ from: z.string(), to: z.string() }),
  rename_map: z.object({ title: z.string().trim().max(120) }),
  set_coaching_notes: z.object({ notes: z.string().trim().max(MAX_COACH_NOTES) }),
};

const quote = (value: string) => `“${value.length > 60 ? `${value.slice(0, 59)}…` : value}”`;

export type EditPlan = { action: MapAction; saved: string } | { error: string };

/** Turns an edit tool call into the map action to apply, with a line saying what was saved. */
export function planEdit(name: string, args: Record<string, unknown>, doc: MapDoc): EditPlan {
  const schema = schemas[name as keyof typeof schemas];
  if (!schema) return { error: `Unknown tool: ${name}` };
  const parsed = schema.safeParse(args);
  if (!parsed.success) {
    return { error: `Those arguments don’t fit: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}` };
  }
  const input = parsed.data as Record<string, unknown>;

  const label = labels(doc);
  const byLabel = new Map([...label].map(([id, tag]) => [tag, id]));
  const find = (ref: unknown) => {
    const wanted = String(ref).trim();
    const id = byLabel.get(wanted.toUpperCase()) ?? (doc.cards.some((c) => c.id === wanted) ? wanted : undefined);
    return id ? doc.cards.find((c) => c.id === id) : undefined;
  };
  const missing = (ref: unknown) => ({ error: `No card called ${String(ref)}. Labels are in get_map (G1, I2, W1…).` });

  switch (name) {
    case 'add_card': {
      const col = COLUMNS.findIndex((column) => column.key === input.lane);
      const id = createId();
      const actions: MapAction[] = [{ type: 'addCard', id, col, text: input.text as string }];
      for (const ref of (input.link_from as string[] | undefined) ?? []) {
        const from = find(ref);
        if (!from || from.col !== col - 1) return { error: `${ref} isn’t a card in ${COLUMNS[col - 1]?.label ?? 'the lane before'}.` };
        actions.push({ type: 'addLink', id: createId(), from: from.id, to: id });
      }
      for (const ref of (input.link_to as string[] | undefined) ?? []) {
        const to = find(ref);
        if (!to || to.col !== col + 1) return { error: `${ref} isn’t a card in ${COLUMNS[col + 1]?.label ?? 'the lane after'}.` };
        actions.push({ type: 'addLink', id: createId(), from: id, to: to.id });
      }
      const tag = `${'GIWCA'[col]}${columnIds(doc.cards, col).length + 1}`;
      return { action: { type: 'batch', actions }, saved: `Added ${tag} to ${COLUMNS[col].label}: ${quote(input.text as string)}.` };
    }
    case 'edit_card': {
      const target = find(input.card);
      if (!target) return missing(input.card);
      return {
        action: { type: 'setText', id: target.id, text: input.text as string },
        saved: `Edited ${label.get(target.id)}, now ${quote(input.text as string)}.`,
      };
    }
    case 'remove_card': {
      const target = find(input.card);
      if (!target) return missing(input.card);
      const tested = target.col === LAST_COLUMN && doc.tests?.some((run) => run.cardId === target.id);
      if (tested) return { error: `${label.get(target.id)} has tests. Finish them in StillTrue before removing it.` };
      return {
        action: { type: 'removeCard', id: target.id },
        saved: `Removed ${label.get(target.id)} (${quote(target.text)}). Labels after it in ${COLUMNS[target.col].label} moved up; read get_map again. It can be restored from the history.`,
      };
    }
    case 'link_cards': {
      const from = find(input.from);
      const to = find(input.to);
      if (!from) return missing(input.from);
      if (!to) return missing(input.to);
      if (to.col !== from.col + 1) return { error: 'Links go one lane to the right, e.g. from Instead to Worries.' };
      if (!canLink(doc, from.id, to.id)) return { error: 'Those two are already linked.' };
      return {
        action: { type: 'addLink', id: createId(), from: from.id, to: to.id },
        saved: `Linked ${label.get(from.id)} ${quote(from.text)} → ${label.get(to.id)} ${quote(to.text)}.`,
      };
    }
    case 'unlink_cards': {
      const from = find(input.from);
      const to = find(input.to);
      const link = from && to ? doc.links.find((l) => l.from === from.id && l.to === to.id) : undefined;
      if (!link) return { error: `${String(input.from)} and ${String(input.to)} aren’t linked.` };
      return { action: { type: 'removeLink', id: link.id }, saved: `Unlinked ${label.get(from!.id)} ${quote(from!.text)} → ${label.get(to!.id)} ${quote(to!.text)}.` };
    }
    case 'set_coaching_notes': {
      const notes = input.notes as string;
      return {
        action: { type: 'setCoachNotes', notes },
        saved: notes ? 'Saved their coaching notes. Every assistant reads them first from now on.' : 'Cleared their coaching notes.',
      };
    }
    default:
      return { action: { type: 'setTitle', title: input.title as string }, saved: `Renamed the map to ${quote(input.title as string)}.` };
  }
}
