import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MapDoc } from '../map/types';
import { handleMessage, type MapStore } from './protocol';
import { callTool, mapText, nextText, testsText } from './tools';

const now = new Date('2026-11-27T12:00:00Z');
const ctx = { now, mapUrl: 'https://example.test/map' };

const doc: MapDoc = {
  version: 1,
  title: 'Delegation',
  cards: [
    { id: 'g', col: 0, ord: 0, text: 'Delegate more.' },
    { id: 'i', col: 1, ord: 0, text: 'I redo work at night.' },
    { id: 'w', col: 2, ord: 0, text: 'The work will be poor.' },
    { id: 'c', col: 3, ord: 0, text: 'Never look incompetent.' },
    { id: 'a', col: 4, ord: 0, text: 'If the work isn’t excellent, I’m a failed leader.' },
    { id: 'a2', col: 4, ord: 1, text: 'If I’m not needed, I have no value.' },
  ],
  links: [
    { id: 'l1', from: 'g', to: 'i' },
    { id: 'l2', from: 'i', to: 'w' },
    { id: 'l3', from: 'w', to: 'c' },
    { id: 'l4', from: 'c', to: 'a' },
  ],
  tests: [
    {
      id: 'r1',
      cardId: 'a',
      startedAt: '2026-11-10T09:00:00Z',
      startRating: 80,
      endedAt: null,
      events: [
        { id: 'm1', type: 'moment', kind: 'counter', at: '2026-11-12T09:00:00Z', text: 'Shipped a rough draft; nobody minded.' },
        {
          id: 't1',
          type: 'test',
          at: '2026-11-13T09:00:00Z',
          plan: { action: 'Send a draft at 80%', when: '2026-11-20T09:00:00Z', cue: 'Friday review', expect: 'They’ll lose trust' },
          result: null,
          skipped: false,
        },
      ],
    },
  ],
};

test('the map lists lanes with short labels, links and the chain behind each assumption', () => {
  const text = mapText(doc);
  assert.match(text, /# Map: “Delegation”/);
  assert.match(text, /- I1: “I redo work at night\.” \(from G1; to W1\)/);
  assert.match(text, /- A1 connects to hidden commitments C1; worries W1; instead I1; goal G1\./);
  assert.match(text, /- A2 connects to nothing yet\./);
});

test('tests show ratings, the overdue check-in, the planned test and moments', () => {
  const text = testsText(doc, now);
  assert.match(text, /## Testing A1/);
  assert.match(text, /Rating now 80, started at 80/);
  assert.match(text, /Weekly check-in: due since 2026-11-17/);
  assert.match(text, /“Send a draft at 80%”; cue: Friday review/);
  assert.match(text, /counterexample: “Shipped a rough draft/);
  assert.equal(testsText(doc, now, 'A2'), 'No test found for A2.');
});

test('what’s next names the due check-in and the unrecorded test', () => {
  const text = nextText(doc, now);
  assert.match(text, /Weekly check-in for A1 is due/);
  assert.match(text, /planned for 2026-11-20 and isn’t recorded/);
});

test('without a synced map, the guide still explains and points to the app', () => {
  const guide = callTool('stilltrue_guide', {}, null, ctx);
  assert.equal(guide.isError, false);
  assert.match(guide.text, /isn’t on the StillTrue server yet/);
  assert.equal(callTool('get_map', {}, null, ctx).isError, true);
});

test('the protocol answers initialize, lists read-only tools, and ignores notifications', async () => {
  const load: MapStore = { load: async () => ({ doc, version: 1 }), save: async () => ({ ok: true }) };
  const init = await handleMessage(
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
    load,
    ctx,
  );
  assert.deepEqual((init as { result: { protocolVersion: string } }).result.protocolVersion, '2025-06-18');
  const list = (await handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, load, ctx)) as {
    result: { tools: Array<{ name: string; annotations: { readOnlyHint: boolean } }> };
  };
  assert.deepEqual(
    list.result.tools.map((t) => t.name),
    [
      'stilltrue_guide', 'get_map', 'get_tests', 'whats_next',
      'start_test', 'log_moment', 'plan_test', 'record_result', 'check_in',
      'add_card', 'edit_card', 'remove_card', 'link_cards', 'unlink_cards', 'set_coaching_notes', 'rename_map',
      'get_history', 'restore_version',
    ],
  );
  // Read tools (and get_history) are read-only; everything else writes. Only remove_card is destructive.
  const read = new Set(['stilltrue_guide', 'get_map', 'get_tests', 'whats_next', 'get_history']);
  for (const tool of list.result.tools) assert.equal(tool.annotations.readOnlyHint, read.has(tool.name), tool.name);
  assert.deepEqual(
    list.result.tools.filter((t) => (t.annotations as { destructiveHint?: boolean }).destructiveHint).map((t) => t.name),
    ['remove_card'],
  );
  assert.equal(await handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }, load, ctx), null);
  const unknown = await handleMessage({ jsonrpc: '2.0', id: 3, method: 'nope' }, load, ctx);
  assert.equal((unknown as { error: { code: number } }).error.code, -32601);
});

/** An in-memory store that behaves like the server's: saves only on top of the current version. */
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
  const answer = (await handleMessage({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name, arguments: args } }, store, ctx)) as {
    result: { content: Array<{ text: string }>; isError: boolean };
  };
  return { text: answer.result.content[0].text, isError: answer.result.isError };
};

test('write tools save moments, results and check-ins through the app’s reducer', async () => {
  const { state, store } = memoryStore(doc);
  const moment = await call(store, 'log_moment', { assumption: 'a1', kind: 'showed_up', text: 'Rewrote a deck at 11pm.' });
  assert.equal(moment.isError, false);
  assert.match(moment.text, /Logged a moment it showed up for A1/);

  const result = await call(store, 'record_result', {
    assumption: 'A1',
    happened: 'They thanked me.',
    learned: 'Rough is fine early on.',
    outcome: 'better',
    rating: 65,
  });
  assert.match(result.text, /Recorded the result for A1 “If the work isn’t excellent, I’m a failed leader\.”: better, now at 65/);

  const checkIn = await call(store, 'check_in', { assumption: 'A1', rating: 60, next: 'done' });
  assert.equal(checkIn.isError, false);
  assert.equal(state.version, 4);
  const run = state.doc.tests![0];
  assert.equal(run.endedAt !== null, true);
  assert.deepEqual(
    run.events.map((e) => e.type),
    ['moment', 'test', 'moment', 'checkin'],
  );
});

test('write tools explain what’s wrong instead of guessing', async () => {
  const { state, store } = memoryStore(doc);
  assert.match((await call(store, 'log_moment', { assumption: 'A2', kind: 'showed_up', text: 'x' })).text, /isn’t being tested yet/);
  assert.match((await call(store, 'start_test', { assumption: 'A1', rating: 50 })).text, /already being tested/);
  assert.match((await call(store, 'check_in', { assumption: 'A9', rating: 50, next: 'notice' })).text, /No big assumption called A9/);
  assert.match((await call(store, 'check_in', { assumption: 'A1', rating: 150, next: 'notice' })).text, /don’t fit/);
  assert.equal(state.version, 1);
});

test('starting a test, then a result with no planned test saves both', async () => {
  const { state, store } = memoryStore(doc);
  assert.equal((await call(store, 'start_test', { assumption: 'A2', rating: 70 })).isError, false);
  const saved = await call(store, 'record_result', {
    assumption: 'A2',
    happened: 'Took a day off; nothing broke.',
    learned: 'The team copes.',
    outcome: 'better',
    rating: 55,
    action: 'Take Friday off without checking Slack',
  });
  assert.match(saved.text, /Saved the test and its result for A2/);
  const run = state.doc.tests!.find((r) => r.cardId === 'a2')!;
  assert.equal(run.events.length, 1);
});

test('a write retries once when the map changed underneath it', async () => {
  const { state, store } = memoryStore(doc);
  let first = true;
  const racy: MapStore = {
    load: store.load,
    save: async (next, base) => {
      if (first) {
        first = false;
        state.version += 1; // the app synced in between
        return { ok: false };
      }
      return store.save(next, base);
    },
  };
  assert.equal((await call(racy, 'log_moment', { assumption: 'A1', kind: 'counterexample', text: 'Shipped at 80%.' })).isError, false);
  assert.equal(state.version, 3);
});
