import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { MapDoc } from '../map/types';
import { describeMap, describePast } from './prompt';
import type { PastReview } from './types';

const doc: MapDoc = {
  version: 1,
  title: 'Test',
  cards: [
    { id: 'goal', col: 0, ord: 0, text: 'Delegate more.' },
    { id: 'redo', col: 1, ord: 0, text: 'I redo work.' },
    { id: 'worry', col: 2, ord: 0, text: 'It will be poor.' },
  ],
  links: [],
};

const { idToShort } = describeMap(doc);

const past = (overrides: Partial<PastReview>): PastReview => ({
  kind: 'sharpen',
  status: 'dismissed',
  cardId: null,
  issue: 'Make it concrete.',
  rewrite: null,
  link: null,
  newCard: null,
  ...overrides,
});

describe('describePast', () => {
  it('returns nothing when there is no history', () => {
    assert.equal(describePast([], idToShort), '');
  });

  it('groups dismissed before applied, using the map’s short ids', () => {
    const text = describePast(
      [
        past({ status: 'applied', kind: 'connect', link: { from: 'redo', to: 'worry' }, issue: 'Link these.' }),
        past({ cardId: 'redo', rewrite: 'I redo   people’s work\nlate at night.' }),
      ],
      idToShort,
    );
    assert.match(text, /^<history>\n## Dismissed\n- sharpen \(c2\): Make it concrete\. Proposed text: "I redo people’s work late at night\."/);
    assert.match(text, /## Applied\n- connect \(whole map\): Link these\. Connection: c2 → c3\n<\/history>$/);
  });

  it('describes added cards by lane', () => {
    const text = describePast([past({ kind: 'add', newCard: { col: 2, text: 'They will judge me.', linkFrom: null } })], idToShort);
    assert.match(text, /New card in Worries: "They will judge me\."/);
  });

  it('leaves out suggestions about cards that no longer exist', () => {
    assert.equal(describePast([past({ cardId: 'gone' })], idToShort), '');
    assert.equal(describePast([past({ link: { from: 'redo', to: 'gone' } })], idToShort), '');
  });

  it('clips long text', () => {
    const text = describePast([past({ issue: 'x'.repeat(500) })], idToShort);
    assert.match(text, /x{239}…/);
    assert.doesNotMatch(text, /x{240}/);
  });
});
