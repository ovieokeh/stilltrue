import type { MapDoc } from './types';

/** A fresh map: one empty goal, ready to type in. */
export function createBlankMap(): MapDoc {
  return {
    version: 1,
    title: '',
    cards: [{ id: 'goal', col: 0, ord: 0, text: '' }],
    links: [],
  };
}

/** A worked example, loaded with /map?example. Never saved over your map. */
export function createExampleMap(): MapDoc {
  const cards = [
    { id: 'g1', col: 0, text: 'Delegate more to my team.' },
    { id: 'i1', col: 1, text: 'I take tasks back when they stall.' },
    { id: 'i2', col: 1, text: 'I redo people’s work late at night.' },
    { id: 'i3', col: 1, text: 'I give vague briefs, then correct.' },
    { id: 'w1', col: 2, text: 'The work will be poor, and it will reflect on me.' },
    { id: 'w2', col: 2, text: 'If they can do it, I’m not needed.' },
    { id: 'c1', col: 3, text: 'I’m committed to never looking incompetent.' },
    { id: 'c2', col: 3, text: 'I’m committed to staying indispensable.' },
    { id: 'a1', col: 4, text: 'If my team’s work isn’t excellent, people will see me as a failed leader.' },
    { id: 'a2', col: 4, text: 'If I’m not needed, I have no value here.' },
  ];
  const pairs = [
    ['g1', 'i1'], ['g1', 'i2'], ['g1', 'i3'],
    ['i1', 'w1'], ['i2', 'w1'], ['i2', 'w2'], ['i3', 'w1'],
    ['w1', 'c1'], ['w2', 'c2'],
    ['c1', 'a1'], ['c2', 'a2'],
  ];

  const seen = new Map<number, number>();
  return {
    version: 1,
    title: 'Delegation',
    cards: cards.map((card) => {
      const ord = seen.get(card.col) ?? 0;
      seen.set(card.col, ord + 1);
      return { ...card, ord };
    }),
    links: pairs.map(([from, to], i) => ({ id: `example-${i}`, from, to })),
  };
}
