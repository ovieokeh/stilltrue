import { COLUMNS } from './columns';
import type { MapCard, MapDoc } from './types';
import { isCheckIn, isMoment, isTest } from '../test/logic';
import type { TestEvent } from '../test/types';

/**
 * What changed between two versions of a map, in plain words, for the history.
 * `cards` lists the cards added or edited, so a view can highlight them.
 */
export interface MapChanges {
  lines: string[];
  cards: Set<string>;
}

const short = (text: string, max = 60) => {
  const clean = text.trim().replace(/\s+/g, ' ');
  return `“${clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean || '(empty)'}”`;
};

const laneOf = (card: MapCard) => COLUMNS[card.col]?.label ?? 'the map';

function eventLine(event: TestEvent, about: string): string {
  if (isMoment(event)) return event.kind === 'counter' ? `Logged a counterexample for ${about}` : `Noted ${about} showing up`;
  if (isTest(event)) return `Planned a test for ${about}`;
  if (isCheckIn(event)) return `Checked in on ${about}: ${event.rating}`;
  return `Added an entry for ${about}`;
}

export function diffMaps(before: MapDoc | null, after: MapDoc): MapChanges {
  const lines: string[] = [];
  const cards = new Set<string>();
  const prev = before ?? { version: 1 as const, title: '', cards: [], links: [] };

  if (prev.title.trim() !== after.title.trim() && after.title.trim()) lines.push(`Renamed the map to ${short(after.title)}`);
  const oldNotes = prev.coach?.notes ?? '';
  const newNotes = after.coach?.notes ?? '';
  if (oldNotes !== newNotes) lines.push(newNotes ? `Updated the coaching notes: ${short(newNotes)}` : 'Cleared the coaching notes');

  const oldCards = new Map(prev.cards.map((card) => [card.id, card]));
  const newCards = new Map(after.cards.map((card) => [card.id, card]));
  const text = (id: string) => short((newCards.get(id) ?? oldCards.get(id))?.text ?? '', 40);

  for (const card of after.cards) {
    const old = oldCards.get(card.id);
    if (!old) {
      lines.push(`Added to ${laneOf(card)}: ${short(card.text)}`);
      cards.add(card.id);
    } else if (old.text.trim() !== card.text.trim()) {
      lines.push(`Edited in ${laneOf(card)}: ${short(old.text, 40)} → ${short(card.text, 40)}`);
      cards.add(card.id);
    }
  }
  for (const card of prev.cards) {
    if (!newCards.has(card.id)) lines.push(`Removed from ${laneOf(card)}: ${short(card.text)}`);
  }

  // Order within a lane, mentioned once per lane.
  const reordered = new Set<number>();
  for (const card of after.cards) {
    const old = oldCards.get(card.id);
    if (old && old.ord !== card.ord) reordered.add(card.col);
  }
  for (const col of reordered) lines.push(`Reordered ${COLUMNS[col].label}`);

  const key = (link: { from: string; to: string }) => `${link.from}>${link.to}`;
  const oldLinks = new Set(prev.links.map(key));
  const newLinks = new Set(after.links.map(key));
  for (const link of after.links) {
    if (!oldLinks.has(key(link))) lines.push(`Linked ${text(link.from)} → ${text(link.to)}`);
  }
  for (const link of prev.links) {
    // A link that went with a removed card is covered by "Removed".
    if (!newLinks.has(key(link)) && newCards.has(link.from) && newCards.has(link.to)) {
      lines.push(`Unlinked ${text(link.from)} → ${text(link.to)}`);
    }
  }

  const oldRuns = new Map((prev.tests ?? []).map((run) => [run.id, run]));
  for (const run of after.tests ?? []) {
    const about = text(run.cardId);
    const old = oldRuns.get(run.id);
    if (!old) lines.push(`Started testing ${about}, at ${run.startRating}`);
    const oldEvents = new Map((old?.events ?? []).map((event) => [event.id, event]));
    for (const event of run.events) {
      const was = oldEvents.get(event.id);
      if (!was) lines.push(eventLine(event, about));
      else if (isTest(event) && isTest(was) && event.result && !was.result) {
        lines.push(`Recorded a test result for ${about}: ${event.result.rating}`);
      } else if (isTest(event) && isTest(was) && event.skipped && !was.skipped) {
        lines.push(`Marked a test for ${about} as not run`);
      }
    }
    for (const event of old?.events ?? []) {
      if (!run.events.some((e) => e.id === event.id)) lines.push(`Removed an entry for ${about}`);
    }
    if (run.endedAt && !old?.endedAt) lines.push(`Finished testing ${about}`);
  }

  return { lines, cards };
}
