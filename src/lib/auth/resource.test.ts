import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withDefaultResource } from './resource';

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
