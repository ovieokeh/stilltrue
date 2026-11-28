import assert from 'node:assert/strict';
import { test } from 'node:test';
import { POST as assist } from '@/app/api/assist/route';
import { POST as refine } from '@/app/api/refine/route';
import { POST as verify } from '@/app/api/refine/verify/route';

const provider = 'anthropic';
const doc = {
  version: 1,
  title: 'Example',
  cards: [{ id: 'assumption', col: 4, ord: 0, text: 'Example assumption' }],
  links: [],
};

function post(path: string, body: object) {
  return new Request(`https://stilltrue.example.test/api/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider, ...body }),
  });
}

test('production AI routes reject missing keys and only send the supplied credential', async (t) => {
  // Node runs this test file in its own process.
  Object.assign(process.env, {
    NODE_ENV: 'production',
    ANTHROPIC_BASE_URL: 'https://provider.example.test',
    ANTHROPIC_API_KEY: 'server-api-key',
    ANTHROPIC_AUTH_TOKEN: 'server-auth-token',
    ANTHROPIC_CUSTOM_HEADERS: 'Authorization: Bearer server-header-token\nX-API-Key: server-header-key',
  });
  const credentials: Headers[] = [];
  const outbound = t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    credentials.push(new Request(input, init).headers);
    return Response.json({ data: [], has_more: false });
  });

  const responses = await Promise.all([
    verify(post('refine/verify', {})),
    refine(post('refine', { doc, model: 'claude-opus-5-5' })),
    assist(post('assist', { doc, task: 'ideas', cardId: 'assumption', apiKey: ' ' })),
  ]);
  for (const response of responses) {
    assert.equal(response.status, 401);
    assert.equal((await response.json()).error.code, 'no_credentials');
  }
  assert.equal(outbound.mock.callCount(), 0);

  const verified = await verify(post('refine/verify', { apiKey: 'user-key' }));
  assert.equal(verified.status, 200);
  assert.equal(outbound.mock.callCount(), 1);
  assert.equal(credentials[0].get('authorization'), 'Bearer user-key');
  assert.equal(credentials[0].has('x-api-key'), false);
});
