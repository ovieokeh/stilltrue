import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assertionWaitMs, MAX_CLOCK_AHEAD_MS, withDefaultResource } from './resource';

const R = 'https://stilltrue.example/api/mcp';
const form = (body: string) =>
  new Request('https://stilltrue.example/api/auth/oauth2/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
  });

test('a missing resource is filled in on authorize and token requests, and only there', async () => {
  const authorize = await withDefaultResource(new Request('https://stilltrue.example/api/auth/oauth2/authorize?client_id=a'), R);
  assert.equal(new URL(authorize.url).searchParams.get('resource'), R);

  const named = new Request(`https://stilltrue.example/api/auth/oauth2/authorize?resource=${encodeURIComponent('https://other/x')}`);
  assert.equal(await withDefaultResource(named, R), named);

  const code = await withDefaultResource(form('grant_type=authorization_code&code=c'), R);
  assert.equal(new URLSearchParams(await code.text()).get('resource'), R);

  const kept = await withDefaultResource(form('grant_type=refresh_token&resource=https%3A%2F%2Fother%2Fx'), R);
  assert.equal(new URLSearchParams(await kept.text()).get('resource'), 'https://other/x');

  const clientCredentials = await withDefaultResource(form('grant_type=client_credentials'), R);
  assert.equal(new URLSearchParams(await clientCredentials.text()).has('resource'), false);

  const session = new Request('https://stilltrue.example/api/auth/get-session');
  assert.equal(await withDefaultResource(session, R), session);
});

test('a signed request stamped slightly ahead of this clock waits until it is valid, within limits', () => {
  const now = Date.parse('2026-12-07T12:00:00.000Z');
  const jwt = (claims: object) => `e30.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.sig`;
  const seconds = now / 1000;
  // 1.5 seconds ahead, like the slow server clock in December: wait it out, plus a margin.
  assert.equal(assertionWaitMs(jwt({ iat: seconds + 1.5, nbf: seconds + 1.5 }), now), 2500);
  // Already valid, or no assertion: no wait.
  assert.equal(assertionWaitMs(jwt({ iat: seconds - 1, nbf: seconds - 1 }), now), 0);
  assert.equal(assertionWaitMs(null, now), 0);
  assert.equal(assertionWaitMs('not.a.jwt', now), 0);
  // Too far ahead to be clock drift: no wait, and Better Auth rejects it as before.
  assert.equal(assertionWaitMs(jwt({ nbf: seconds + MAX_CLOCK_AHEAD_MS / 1000 + 1 }), now), 0);
});
