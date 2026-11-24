import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { MapDoc } from '../map/types';
import { parseShortId, toReviews } from './normalize';
import { describeMap } from './prompt';
import type { RefineOutput } from './schema';

const doc: MapDoc = {
  version: 1,
  title: 'Test',
  cards: [
    { id: 'goal', col: 0, ord: 0, text: 'Delegate more.' },
    { id: 'redo', col: 1, ord: 0, text: 'I redo work.' },
    { id: 'worry', col: 2, ord: 0, text: 'It will be poor.' },
    { id: 'commit', col: 3, ord: 0, text: 'Never look incompetent.' },
    { id: 'assume', col: 4, ord: 0, text: 'People will think I am incompetent.' },
  ],
  links: [{ id: 'l1', from: 'goal', to: 'redo' }],
};

const { shortToId, text } = describeMap(doc);

type RawReview = RefineOutput['reviews'][number];
const review = (overrides: Partial<RawReview>): RawReview => ({
  kind: 'deepen',
  card: null,
  issue: 'Go one level deeper.',
  rewrite: null,
  connect: null,
  add: null,
  ...overrides,
});
const run = (...reviews: RawReview[]) => toReviews({ summary: 'ok', reviews }, doc, shortToId);

describe('describeMap', () => {
  it('numbers cards lane by lane and lists them with bracketed ids', () => {
    assert.equal(shortToId.get('c1'), 'goal');
    assert.equal(shortToId.get('c5'), 'assume');
    assert.match(text, /\[c5\] People will think I am incompetent\./);
    assert.match(text, /c1 → c2/);
  });
});

describe('parseShortId', () => {
  it('accepts the forms models actually write', () => {
    for (const raw of ['c5', '[c5]', 'C5', 'card c5', ' c5 ', '5', 'c05']) {
      assert.equal(parseShortId(raw), 'c5', raw);
    }
  });

  it('returns null without a number', () => {
    assert.equal(parseShortId('the assumption'), null);
    assert.equal(parseShortId(null), null);
  });
});

describe('toReviews', () => {
  it('resolves a bracketed card id and keeps the rewrite (the reported bug)', () => {
    const { reviews, stats } = run(review({ card: '[c5]', rewrite: 'If I am not excellent, I lose trust.' }));
    assert.equal(reviews.length, 1);
    assert.equal(reviews[0].cardId, 'assume');
    assert.equal(reviews[0].rewrite, 'If I am not excellent, I lose trust.');
    assert.equal(reviews[0].status, 'open');
    assert.equal(stats.unknownCards, 0);
  });

  it('keeps a review with an unknown card as whole-map advice, without its rewrite', () => {
    const { reviews, stats } = run(review({ card: 'c99', rewrite: 'Something' }));
    assert.equal(reviews.length, 1);
    assert.equal(reviews[0].cardId, null);
    assert.equal(reviews[0].rewrite, null);
    assert.equal(stats.unknownCards, 1);
    assert.equal(stats.droppedChanges, 1);
  });

  it('drops a link between non-adjacent lanes but keeps the advice', () => {
    const { reviews, stats } = run(review({ kind: 'connect', connect: { from: 'c1', to: 'c3' } }));
    assert.equal(reviews.length, 1);
    assert.equal(reviews[0].link, null);
    assert.equal(stats.droppedChanges, 1);
  });

  it('drops a link that already exists', () => {
    const { reviews } = run(review({ kind: 'connect', connect: { from: 'c1', to: 'c2' } }));
    assert.equal(reviews[0].link, null);
  });

  it('keeps a valid link', () => {
    const { reviews } = run(review({ kind: 'connect', connect: { from: '[c2]', to: 'c3' } }));
    assert.deepEqual(reviews[0].link, { from: 'redo', to: 'worry' });
  });

  it('adds a card and only links it from the lane directly to its left', () => {
    const ok = run(review({ kind: 'add', add: { lane: 'worries', text: 'A new worry.', linkFrom: 'c2' } }));
    assert.deepEqual(ok.reviews[0].newCard, { col: 2, text: 'A new worry.', linkFrom: 'redo' });

    const far = run(review({ kind: 'add', add: { lane: 'worries', text: 'A new worry.', linkFrom: 'c1' } }));
    assert.equal(far.reviews[0].newCard?.linkFrom, null);
  });

  it('drops only reviews that say nothing', () => {
    const { reviews, stats } = run(review({ issue: '   ' }), review({}));
    assert.equal(reviews.length, 1);
    assert.equal(stats.received, 2);
    assert.equal(stats.kept, 1);
  });
});
