import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { NextRequest } from 'next/server';
import { POST as unsubscribe } from '@/app/api/nudges/off/route';
import { serveMcp } from '@/lib/mcp/server/serve';
import { proxy } from '@/proxy';
import { closeDb } from './db';
import { InvalidBody, requestJson } from './request-body';
import { allowRequests, networkBuckets } from './request-quota';

const SITE = 'http://127.0.0.1:3000';
let dir = '';
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'stilltrue-edge-'));
  Object.assign(process.env, { STILLTRUE_DATA_DIR: dir, BETTER_AUTH_URL: SITE });
});
after(async () => {
  closeDb();
  await rm(dir, { recursive: true, force: true });
});

test('API writes must come from the site itself; machine routes and reads are exempt', () => {
  const call = (path: string, method: string, origin?: string) =>
    proxy(new NextRequest(SITE + path, { method, headers: origin ? { origin } : {} }));
  assert.equal(call('/api/sync', 'PUT', 'https://evil.example').status, 403);
  assert.equal(call('/api/sync', 'PUT').status, 403);
  assert.equal(call('/api/sync', 'PUT', SITE).status, 200);
  assert.equal(call('/api/sync', 'GET', 'https://evil.example').status, 200);
  for (const path of ['/api/mcp', '/api/auth/oauth2/token', '/api/auth/oauth2/register', '/api/nudges/off']) {
    assert.equal(call(path, 'POST', 'https://chatgpt.com').status, 200, path);
  }
});

test('bodies are size- and type-checked before they are parsed', async () => {
  const json = (body: string, type = 'application/json') =>
    new Request(SITE + '/x', { method: 'POST', headers: { 'content-type': type }, body });
  assert.deepEqual(await requestJson(json('{"a":1}'), 100), { a: 1 });
  await assert.rejects(requestJson(json('x'.repeat(200)), 100), (error) => error instanceof InvalidBody && error.status === 413);
  await assert.rejects(requestJson(json('{}', 'text/plain'), 100), (error) => error instanceof InvalidBody && error.status === 415);
  await assert.rejects(requestJson(json('{not json'), 100), (error) => error instanceof InvalidBody && error.status === 400);
});

test('rate limits count per window, and without a trusted proxy only the site-wide limit applies', () => {
  const now = Date.parse('2026-12-07T12:00:00Z');
  const buckets: Parameters<typeof allowRequests>[0] = [['test-recipient', 'me@example.com', 2]];
  assert.equal(allowRequests(buckets, 60_000, now), true);
  assert.equal(allowRequests(buckets, 60_000, now + 1), true);
  assert.equal(allowRequests(buckets, 60_000, now + 2), false);
  // The next window starts fresh.
  assert.equal(allowRequests(buckets, 60_000, now + 60_000), true);

  const request = new Request(SITE, { headers: { 'x-forwarded-for': '203.0.113.9' } });
  assert.deepEqual(networkBuckets(request, 'code', 20, 80), [['code-total', 'global', 80]]);
});

test('MCP batches are capped at 10 messages', async () => {
  const store = { load: async () => null, save: async () => ({ ok: false }) };
  const batch = (count: number) =>
    new Request(SITE + '/api/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(Array.from({ length: count }, (_, i) => ({ jsonrpc: '2.0', id: i, method: 'ping' }))),
    });
  assert.equal((await serveMcp(batch(11), store)).status, 400);
  assert.equal((await serveMcp(batch(2), store)).status, 200);
});

test('the unsubscribe button must come from the site; mail apps’ one-click requests may come from anywhere', async () => {
  const post = (body: string, origin?: string) =>
    unsubscribe(
      new Request(SITE + '/api/nudges/off?u=nobody&t=wrong', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', ...(origin ? { origin } : {}) },
        body,
      }),
    );
  assert.equal((await post('', 'https://evil.example')).status, 403);
  assert.equal((await post('', SITE)).status, 303);
  // A wrong token is refused either way, but a one-click request isn't blocked for its origin.
  assert.equal((await post('List-Unsubscribe=One-Click')).status, 404);
});
