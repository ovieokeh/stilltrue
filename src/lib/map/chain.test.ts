import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linkPhrase } from './chain';
import type { MapDoc } from './types';

const doc: MapDoc = {
  version: 1,
  title: 'Test',
  cards: [
    { id: 'g', col: 0, ord: 0, text: 'Goal' },
    { id: 'i1', col: 1, ord: 0, text: 'One' },
    { id: 'i2', col: 1, ord: 1, text: 'Two' },
    { id: 'w1', col: 2, ord: 0, text: 'Worry' },
    { id: 'a', col: 4, ord: 0, text: 'Assumption' },
  ],
  links: [
    { id: 'l1', from: 'g', to: 'i1' },
    { id: 'l2', from: 'g', to: 'i2' },
    { id: 'l3', from: 'i1', to: 'w1' },
  ],
};

test('links read as sentences, with the right plural', () => {
  assert.deepEqual(linkPhrase(doc, 'g', 'forward'), { text: '2 things I do instead', ask: false });
  assert.deepEqual(linkPhrase(doc, 'i1', 'back'), { text: 'Against your goal', ask: false });
  assert.deepEqual(linkPhrase(doc, 'i1', 'forward'), { text: 'Because of 1 worry', ask: false });
  assert.deepEqual(linkPhrase(doc, 'w1', 'back'), { text: 'Drives 1 behavior', ask: false });
});

test('a card with no link forward asks the next question', () => {
  assert.deepEqual(linkPhrase(doc, 'i2', 'forward'), { text: 'Why? Add a worry', ask: true });
});

test('nothing to say: no link back, the first lane, the last lane', () => {
  assert.equal(linkPhrase(doc, 'g', 'back'), null);
  assert.equal(linkPhrase(doc, 'a', 'back'), null);
  assert.equal(linkPhrase(doc, 'a', 'forward'), null);
});
