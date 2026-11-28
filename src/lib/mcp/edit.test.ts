import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MapDoc } from '../map/types';
import { handleMessage, type MapStore } from './protocol';

const ctx = { now: new Date('2026-11-27T12:00:00Z'), mapUrl: 'https://example.test/map' };

const doc: MapDoc = {
  version: 1,
  title: 'Delegation',
  cards: [
    { id: 'g', col: 0, ord: 0, text: 'Delegate more.' },
    { id: 'i', col: 1, ord: 0, text: 'I redo work.' },
    { id: 'w', col: 2, ord: 0, text: 'It will be poor.' },
    { id: 'a', col: 4, ord: 0, text: 'If it isn’t excellent, I fail.' },
  ],
  links: [{ id: 'l1', from: 'g', to: 'i' }],
  tests: [{ id: 'r', cardId: 'a', startedAt: '2026-11-01T00:00:00Z', startRating: 80, events: [], endedAt: null }],
};

function memoryStore(initial: MapDoc) {
  const state = { doc: initial, version: 1 };
  const store: MapStore = {
    load: async () => ({ doc: state.doc, version: state.version }),
    save: async (next, base) => {
      if (base !== state.version) return { ok: false };
      state.doc = next;
      state.version += 1;
      return { ok: true };
    },
  };
  return { state, store };
}

const call = async (store: MapStore, name: string, args: Record<string, unknown>) => {
  const answer = (await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, store, ctx)) as {
    result: { content: Array<{ text: string }>; isError: boolean };
  };
  return { text: answer.result.content[0].text, isError: answer.result.isError };
};

test('add_card adds to a lane and links both ways by label', async () => {
  const { state, store } = memoryStore(doc);
  const added = await call(store, 'add_card', { lane: 'worries', text: 'They’ll think I’m lazy.', link_from: ['I1'] });
  assert.equal(added.isError, false);
  assert.match(added.text, /Added W2 to Worries/);
  const card = state.doc.cards.find((c) => c.text === 'They’ll think I’m lazy.')!;
  assert.equal(card.col, 2);
  assert.ok(state.doc.links.some((l) => l.from === 'i' && l.to === card.id));

  const commitment = await call(store, 'add_card', { lane: 'commitments', text: 'Never look lazy.', link_from: ['W2'], link_to: ['A1'] });
  assert.equal(commitment.isError, false);
  assert.equal(state.version, 3);
});

test('edit, link, unlink and rename change only what they say', async () => {
  const { state, store } = memoryStore(doc);
  assert.match((await call(store, 'edit_card', { card: 'i1', text: 'I redo people’s work at night.' })).text, /Edited I1/);
  assert.equal(state.doc.cards.find((c) => c.id === 'i')!.text, 'I redo people’s work at night.');
  assert.match((await call(store, 'link_cards', { from: 'I1', to: 'W1' })).text, /Linked I1 “I redo people’s work at night\.” → W1 “It will be poor\.”/);
  assert.match((await call(store, 'link_cards', { from: 'I1', to: 'W1' })).text, /already linked/);
  assert.match((await call(store, 'link_cards', { from: 'G1', to: 'W1' })).text, /one lane to the right/);
  assert.match((await call(store, 'unlink_cards', { from: 'G1', to: 'I1' })).text, /Unlinked G1 “Delegate more\.” → I1/);
  assert.match((await call(store, 'rename_map', { title: 'Letting go' })).text, /Renamed the map/);
  assert.equal(state.doc.title, 'Letting go');
});

test('remove_card removes, but not an assumption with tests', async () => {
  const { state, store } = memoryStore(doc);
  assert.match((await call(store, 'remove_card', { card: 'A1' })).text, /has tests/);
  const removed = await call(store, 'remove_card', { card: 'W1' });
  assert.equal(removed.isError, false);
  assert.equal(state.doc.cards.some((c) => c.id === 'w'), false);
  assert.match((await call(store, 'edit_card', { card: 'W9', text: 'x' })).text, /No card called W9/);
});

test('coaching notes are saved, lead the guide, show in the map, and clear', async () => {
  const { state, store } = memoryStore(doc);
  const saved = await call(store, 'set_coaching_notes', { notes: 'Be brief. Call out when I’m vague. No cheerleading.' });
  assert.equal(saved.isError, false);
  assert.equal(state.doc.coach?.notes, 'Be brief. Call out when I’m vague. No cheerleading.');

  const guide = await call(store, 'stilltrue_guide', {});
  assert.match(guide.text, /^# How they want to be coached \(their words\)\nBe brief\./);
  assert.match(guide.text, /never choose a rating for them/);
  assert.match(guide.text, /## Voice/);
  assert.match((await call(store, 'get_map', {})).text, /## Their coaching notes\nBe brief\./);

  // Saving the same notes again changes nothing; empty clears them.
  assert.match((await call(store, 'set_coaching_notes', { notes: 'Be brief. Call out when I’m vague. No cheerleading.' })).text, /Nothing changed/);
  assert.equal((await call(store, 'set_coaching_notes', { notes: '' })).isError, false);
  assert.equal(state.doc.coach, undefined);
  assert.doesNotMatch((await call(store, 'stilltrue_guide', {})).text, /How they want to be coached \(their words\)/);
});
