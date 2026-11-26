import { COLUMNS } from './columns';
import type { MapDoc } from './types';

/**
 * The words that describe how cards connect, per lane.
 * Links read as sentences ("Because of 2 worries") instead of counts ("2 →").
 */
export interface LaneWords {
  /** The dashed button under the lane. */
  add: string;
  /** Asked above the field when adding a card to this lane. */
  ask: string;
  /** The add sheet's main button. */
  addButton: string;
  /** Asked over the cards in the lane before, when adding a card here. Null for the first lane. */
  drives: string | null;
  /** How a card relates to its links in the lane before. Null for the first lane. */
  back: ((count: number) => string) | null;
  /** How a card relates to its links in the lane after. Null for the last lane. */
  forward: ((count: number) => string) | null;
  /** Shown instead of `forward` when there are no links yet. */
  forwardAsk: string | null;
  /** The link sheet, for choosing a card's links in the lane after. */
  linkAsk: string | null;
  linkHint: string | null;
  /** The link sheet's row for adding a new card to the lane after. */
  linkNew: string | null;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const LANE_WORDS: readonly LaneWords[] = [
  {
    add: 'Add a goal',
    ask: 'What do you want to get better at?',
    addButton: 'Add goal',
    drives: null,
    back: null,
    forward: (n) => `${count(n, 'thing', 'things')} I do instead`,
    forwardAsk: 'What do you do instead?',
    linkAsk: 'What do you do instead?',
    linkHint: 'Tick what works against this goal.',
    linkNew: 'Something else I do',
  },
  {
    add: 'Add something you do instead',
    ask: 'What do you do, or not do, instead?',
    addButton: 'Add behavior',
    drives: 'Which goal does it work against?',
    back: (n) => (n === 1 ? 'Against your goal' : `Against ${n} goals`),
    forward: (n) => `Because of ${count(n, 'worry', 'worries')}`,
    forwardAsk: 'Why? Add a worry',
    linkAsk: 'Why do you do this?',
    linkHint: 'Tick the worries behind it.',
    linkNew: 'A different worry',
  },
  {
    add: 'Add a worry',
    ask: 'What are you afraid would happen?',
    addButton: 'Add worry',
    drives: 'Which of these does it drive?',
    back: (n) => `Drives ${count(n, 'behavior', 'behaviors')}`,
    forward: (n) => `Leads to ${count(n, 'commitment', 'commitments')}`,
    forwardAsk: 'What does it commit you to?',
    linkAsk: 'What does it commit you to?',
    linkHint: 'Tick the commitments it leads to.',
    linkNew: 'A different commitment',
  },
  {
    add: 'Add a commitment',
    ask: 'What are you committed to?',
    addButton: 'Add commitment',
    drives: 'Which worry does it guard against?',
    back: (n) => `Guards against ${count(n, 'worry', 'worries')}`,
    forward: (n) => `Rests on ${count(n, 'assumption', 'assumptions')}`,
    forwardAsk: 'What would have to be true?',
    linkAsk: 'What would have to be true?',
    linkHint: 'Tick the assumptions it rests on.',
    linkNew: 'A different assumption',
  },
  {
    add: 'Add an assumption',
    ask: 'What would have to be true?',
    addButton: 'Add assumption',
    drives: 'Which commitment does it hold up?',
    back: (n) => `Holds up ${count(n, 'commitment', 'commitments')}`,
    forward: null,
    forwardAsk: null,
    linkAsk: null,
    linkHint: null,
    linkNew: null,
  },
];

if (LANE_WORDS.length !== COLUMNS.length) throw new Error('LANE_WORDS must have one entry per lane');

/** A card's link sentence to one side, or null when there is nothing to say. */
export function linkPhrase(doc: MapDoc, cardId: string, side: 'back' | 'forward') {
  const card = doc.cards.find((c) => c.id === cardId);
  if (!card) return null;
  const words = LANE_WORDS[card.col];
  if (side === 'back') {
    const n = doc.links.filter((link) => link.to === cardId).length;
    return words.back && n > 0 ? { text: words.back(n), ask: false } : null;
  }
  const n = doc.links.filter((link) => link.from === cardId).length;
  if (!words.forward || !words.forwardAsk) return null;
  return n > 0 ? { text: words.forward(n), ask: false } : { text: words.forwardAsk, ask: true };
}
