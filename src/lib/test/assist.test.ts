import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { MapDoc } from '../map/types';
import { assistPrompt, describeContext } from './assist';

const doc: MapDoc = {
  version: 1,
  title: 'T',
  cards: [
    { id: 'g', col: 0, ord: 0, text: 'Delegate more.' },
    { id: 'i', col: 1, ord: 0, text: 'I redo work at night.' },
    { id: 'w', col: 2, ord: 0, text: 'It will reflect on me.' },
    { id: 'c', col: 3, ord: 0, text: 'Never look sloppy.' },
    { id: 'a', col: 4, ord: 0, text: 'Less than excellent work will be judged as my failure.' },
    { id: 'x', col: 4, ord: 1, text: 'Unrelated assumption.' },
  ],
  links: [
    { id: '1', from: 'g', to: 'i' },
    { id: '2', from: 'i', to: 'w' },
    { id: '3', from: 'w', to: 'c' },
    { id: '4', from: 'c', to: 'a' },
  ],
  tests: [
    {
      id: 'r',
      cardId: 'a',
      startedAt: '2026-11-20T00:00:00.000Z',
      startRating: 85,
      endedAt: null,
      events: [{ id: 'm', type: 'moment', kind: 'counter', at: '2026-11-21T00:00:00.000Z', text: 'Jerry liked the rough draft.' }],
    },
  ],
};

describe('assist context', () => {
  it('includes the assumption, its chain back to the goal, and logged moments', () => {
    const context = describeContext(doc, 'a')!;
    assert.match(context, /<assumption>\nLess than excellent/);
    assert.match(context, /Hidden commitment: Never look sloppy\.\nWorry: It will reflect on me\.\nInstead \(behavior\): I redo work at night\.\nGoal: Delegate more\./);
    assert.match(context, /Counterexample: Jerry liked the rough draft\./);
  });

  it('only accepts big assumptions that exist and have text', () => {
    assert.equal(describeContext(doc, 'c'), null);
    assert.equal(describeContext(doc, 'missing'), null);
  });

  it('leaves out moments from a run on another assumption', () => {
    assert.match(describeContext(doc, 'x')!, /<moments>\n\(none\)/);
  });

  it('adds only the inputs given', () => {
    const prompt = assistPrompt('predict', 'CTX', { action: 'Send the draft.' });
    assert.match(prompt, /<test>\nSend the draft\.\n<\/test>/);
    assert.doesNotMatch(prompt, /<prediction>/);
  });
});
