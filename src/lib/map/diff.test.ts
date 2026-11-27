import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diffMaps } from './diff';
import type { MapDoc } from './types';

const before: MapDoc = {
  version: 1,
  title: 'Delegation',
  cards: [
    { id: 'g', col: 0, ord: 0, text: 'Delegate more.' },
    { id: 'i', col: 1, ord: 0, text: 'I redo work.' },
    { id: 'w', col: 2, ord: 0, text: 'It will be poor.' },
    { id: 'a', col: 4, ord: 0, text: 'If it isn’t excellent, I fail.' },
  ],
  links: [
    { id: 'l1', from: 'g', to: 'i' },
    { id: 'l2', from: 'i', to: 'w' },
  ],
};

test('nothing changed says nothing', () => {
  assert.deepEqual(diffMaps(before, before).lines, []);
});

test('cards added, edited and removed, with links and the title', () => {
  const after: MapDoc = {
    ...before,
    title: 'Delegating',
    cards: [
      { id: 'g', col: 0, ord: 0, text: 'Delegate more.' },
      { id: 'i', col: 1, ord: 0, text: 'I redo people’s work at night.' },
      { id: 'a', col: 4, ord: 0, text: 'If it isn’t excellent, I fail.' },
      { id: 'w2', col: 2, ord: 0, text: 'They’ll think I don’t care.' },
    ],
    links: [
      { id: 'l1', from: 'g', to: 'i' },
      { id: 'l3', from: 'i', to: 'w2' },
    ],
  };
  const changes = diffMaps(before, after);
  assert.deepEqual(changes.lines, [
    'Renamed the map to “Delegating”',
    'Edited in Instead: “I redo work.” → “I redo people’s work at night.”',
    'Added to Worries: “They’ll think I don’t care.”',
    'Removed from Worries: “It will be poor.”',
    'Linked “I redo people’s work at night.” → “They’ll think I don’t care.”',
  ]);
  assert.deepEqual([...changes.cards].sort(), ['i', 'w2']);
});

test('the test loop reads as steps', () => {
  const started: MapDoc = {
    ...before,
    tests: [{ id: 'r', cardId: 'a', startedAt: '2026-11-01T00:00:00Z', startRating: 80, events: [], endedAt: null }],
  };
  assert.deepEqual(diffMaps(before, started).lines, ['Started testing “If it isn’t excellent, I fail.”, at 80']);
  const later: MapDoc = {
    ...started,
    tests: [
      {
        ...started.tests![0],
        endedAt: '2026-11-20T00:00:00Z',
        events: [
          { id: 'm', type: 'moment', kind: 'counter', at: '2026-11-02T00:00:00Z', text: 'x' },
          { id: 'c', type: 'checkin', at: '2026-11-20T00:00:00Z', rating: 30, next: 'done' },
        ],
      },
    ],
  };
  assert.deepEqual(diffMaps(started, later).lines, [
    'Logged a counterexample for “If it isn’t excellent, I fail.”',
    'Checked in on “If it isn’t excellent, I fail.”: 30',
    'Finished testing “If it isn’t excellent, I fail.”',
  ]);
});

test('coaching notes changes read as one line, and cleanMap keeps them', async () => {
  const { cleanMap } = await import('./storage');
  const withNotes: MapDoc = { ...before, coach: { notes: '  Be blunt.  ' } };
  assert.deepEqual(cleanMap(withNotes).coach, { notes: 'Be blunt.' });
  assert.equal(cleanMap({ ...before, coach: { notes: '   ' } }).coach, undefined);
  assert.deepEqual(diffMaps(before, cleanMap(withNotes)).lines, ['Updated the coaching notes: “Be blunt.”']);
  assert.deepEqual(diffMaps(cleanMap(withNotes), before).lines, ['Cleared the coaching notes']);
});
