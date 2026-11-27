import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MapDoc } from '../map/types';
import { handleMessage } from './protocol';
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
  assert.match(guide.text, /hasn’t been synced/);
  assert.equal(callTool('get_map', {}, null, ctx).isError, true);
});

test('the protocol answers initialize, lists read-only tools, and ignores notifications', async () => {
  const load = async () => doc;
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
    ['stilltrue_guide', 'get_map', 'get_tests', 'whats_next'],
  );
  assert.ok(list.result.tools.every((t) => t.annotations.readOnlyHint));
  assert.equal(await handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }, load, ctx), null);
  const unknown = await handleMessage({ jsonrpc: '2.0', id: 3, method: 'nope' }, load, ctx);
  assert.equal((unknown as { error: { code: number } }).error.code, -32601);
});
