import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { closeDb, getDb } from './db';
import { clientSummary, disconnect, isConnected, listConnections } from './connections';

let dir = '';
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'stilltrue-connections-'));
  process.env.STILLTRUE_DATA_DIR = dir;
});
after(async () => {
  closeDb();
  await rm(dir, { recursive: true, force: true });
});

test('a connection lasts until disconnected, and disconnecting removes its tokens', () => {
  const db = getDb();
  // Stand-ins for Better Auth's tables, with the columns these queries use.
  db.exec(`
    CREATE TABLE "user" (id TEXT PRIMARY KEY, email TEXT);
    CREATE TABLE "oauthClient" ("clientId" TEXT PRIMARY KEY, name TEXT, "redirectUris" TEXT NOT NULL, disabled INTEGER);
    CREATE TABLE "oauthConsent" (id TEXT PRIMARY KEY, "clientId" TEXT, "userId" TEXT, "createdAt" TEXT);
    CREATE TABLE "oauthAccessToken" (id TEXT PRIMARY KEY, "clientId" TEXT, "userId" TEXT, "createdAt" TEXT);
    CREATE TABLE "oauthRefreshToken" (id TEXT PRIMARY KEY, "clientId" TEXT, "userId" TEXT, "createdAt" TEXT);
  `);
  db.prepare('INSERT INTO "user" VALUES (?, ?)').run('me', 'me@example.com');
  db.prepare('INSERT INTO "oauthClient" VALUES (?, ?, ?, 0)').run('gpt', 'ChatGPT', '["https://chatgpt.com/connector/oauth/abc"]');
  db.prepare('INSERT INTO "oauthClient" VALUES (?, ?, ?, 0)').run('anon', null, 'https://claude.ai/api/mcp/auth_callback');
  db.prepare('INSERT INTO "oauthConsent" VALUES (?, ?, ?, ?)').run('c1', 'gpt', 'me', '2026-11-20T10:00:00.000Z');
  db.prepare('INSERT INTO "oauthRefreshToken" VALUES (?, ?, ?, ?)').run('r1', 'gpt', 'me', '2026-11-27T09:00:00.000Z');
  db.prepare('INSERT INTO "oauthAccessToken" VALUES (?, ?, ?, ?)').run('a1', 'gpt', 'me', '2026-11-27T09:00:00.000Z');

  assert.equal(isConnected('me', 'gpt'), true);
  assert.equal(isConnected('me', 'anon'), false);
  assert.equal(isConnected('someone-else', 'gpt'), false);
  assert.deepEqual(listConnections('me'), [
    { clientId: 'gpt', name: 'ChatGPT', host: 'chatgpt.com', connectedAt: '2026-11-20T10:00:00.000Z', lastActiveAt: '2026-11-27T09:00:00.000Z' },
  ]);
  assert.deepEqual(clientSummary('anon'), { name: 'An assistant', host: 'claude.ai' });
  assert.equal(clientSummary('nobody'), null);

  assert.equal(disconnect('me', 'gpt'), true);
  assert.equal(isConnected('me', 'gpt'), false);
  assert.deepEqual(listConnections('me'), []);
  for (const table of ['oauthAccessToken', 'oauthRefreshToken']) {
    assert.equal((db.prepare(`SELECT count(*) AS n FROM "${table}"`).get() as { n: number }).n, 0);
  }
  assert.equal(disconnect('me', 'gpt'), false);
});
