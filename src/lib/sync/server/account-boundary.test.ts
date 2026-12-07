import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { DELETE as deleteAccount } from '@/app/api/account/route';
import { POST as authPost } from '@/app/api/auth/[...all]/route';
import { POST as verifyAi } from '@/app/api/refine/verify/route';
import { GET as fetchMap, PUT as updateMap } from '@/app/api/sync/route';
import { EXPECTED_ACCOUNT } from '@/lib/auth/account';
import { getAuth } from '@/lib/auth/server';
import { codeHash } from '@/lib/auth/verification';
import { createBlankMap } from '@/lib/map/seed';
import { closeDb } from '@/lib/server/db';

const origin = 'http://127.0.0.1:3000';
let directory = '';
before(async () => {
  directory = await mkdtemp(join(tmpdir(), 'stilltrue-account-boundary-'));
  Object.assign(process.env, {
    STILLTRUE_DATA_DIR: directory,
    STILLTRUE_ENCRYPTION_KEY: Buffer.alloc(32, 8).toString('base64'),
    BETTER_AUTH_URL: origin,
    BETTER_AUTH_SECRET: 'synthetic-key-for-account-boundary-tests-only',
  });
});
after(async () => {
  closeDb();
  await rm(directory, { recursive: true, force: true });
});

function request(path: string, options: { method?: string; cookie?: string; account?: string; body?: object } = {}) {
  const headers = new Headers({ origin });
  if (options.cookie) headers.set('cookie', options.cookie);
  if (options.account) headers.set(EXPECTED_ACCOUNT, options.account);
  if (options.body) headers.set('content-type', 'application/json');
  return new Request(origin + path, { method: options.method, headers, body: options.body && JSON.stringify(options.body) });
}

async function signIn(email: string) {
  const auth = await getAuth();
  const code = '148263';
  await (await auth.$context).internalAdapter.createVerificationValue({
    identifier: `sign-in-otp-${email}`,
    value: codeHash(process.env.BETTER_AUTH_SECRET!, code) + ':0',
    expiresAt: new Date(Date.now() + 60_000),
  });
  const response = await authPost(request('/api/auth/sign-in/email-otp', { method: 'POST', body: { email, otp: code } }));
  assert.equal(response.status, 200);
  const { user } = await response.json();
  const cookie = response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
  assert.ok(cookie);
  return { account: user.id as string, cookie };
}

test('account-bound requests follow the cookie identity and reject stale browser operations', async () => {
  const alice = await signIn('alice@example.test');
  const bob = await signIn('bob@example.test');
  const map = { ...createBlankMap(), title: 'Bob’s map' };
  const save = await updateMap(request('/api/sync', { ...bob, method: 'PUT', body: { baseVersion: 0, doc: map } }));
  assert.equal(save.status, 200);

  const stale = { account: alice.account, cookie: bob.cookie };
  const rejected = await Promise.all([
    fetchMap(request('/api/sync', stale)),
    updateMap(request('/api/sync', { ...stale, method: 'PUT', body: { baseVersion: 1, doc: createBlankMap() } })),
    deleteAccount(request('/api/account', { ...stale, method: 'DELETE' })),
    authPost(request('/api/auth/sign-out', { ...stale, method: 'POST' })),
    verifyAi(request('/api/refine/verify', { ...stale, method: 'POST', body: { provider: 'anthropic' } })),
  ]);
  for (const response of rejected) {
    assert.equal(response.status, 409);
    assert.equal((await response.json()).error.code, 'account_changed');
  }
  assert.equal((await fetchMap(request('/api/sync', { cookie: bob.cookie }))).status, 409);
  assert.equal((await fetchMap(request('/api/sync', { account: bob.account }))).status, 401);
  const result = await fetchMap(request('/api/sync', bob));
  assert.equal((await result.json()).doc.title, map.title);
});
