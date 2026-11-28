import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { loadMap, saveMap } from '../map/storage';
import { createBlankMap } from '../map/seed';
import { defaultAiSettings, loadAiSettings, saveAiSettings } from '../refine/settings';
import { accountWorkspace, clearBrowserWorkspaces, LOCAL_WORKSPACE, readWorkspaceItem, removeAccountWorkspace, writeWorkspaceItem } from './storage';

const records = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    get length() { return records.size; },
    key: (index: number) => [...records.keys()][index] ?? null,
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => records.set(key, value),
    removeItem: (key: string) => records.delete(key),
  },
});
beforeEach(() => records.clear());

const alice = accountWorkspace('alice');
const bob = accountWorkspace('bob');
const map = (title: string) => ({ ...createBlankMap(), title });

test('a legacy map moves only into its recorded account workspace', () => {
  records.set('stilltrue:mapOwner', 'alice');
  records.set('immunity-map:map:v1', JSON.stringify(map('Alice’s legacy map')));
  assert.equal(loadMap(bob), null);
  assert.equal(loadMap(LOCAL_WORKSPACE), null);
  assert.equal(loadMap(alice)?.doc.title, 'Alice’s legacy map');
  assert.equal(records.has('immunity-map:map:v1'), false);
  assert.equal(records.get('stilltrue:mapOwner'), 'alice');
  assert.equal(loadMap(alice)?.doc.title, 'Alice’s legacy map');
  assert.equal(loadMap(alice)?.checkpoint, null);
});

test('an unowned legacy map stays signed out, and unscoped AI state is never adopted', () => {
  records.set('immunity-map:map:v1', JSON.stringify(map('Signed-out draft')));
  records.set('immunity-map:review:v1', 'old review');
  records.set('immunity-map:ai:v1', JSON.stringify({ ...defaultAiSettings(), apiKey: 'old key' }));
  assert.equal(loadMap(alice), null);
  assert.equal(loadMap(LOCAL_WORKSPACE)?.doc.title, 'Signed-out draft');
  for (const workspace of [LOCAL_WORKSPACE, alice, bob] as const) {
    assert.equal(readWorkspaceItem(workspace, 'review'), null);
    assert.equal(loadAiSettings(workspace).apiKey, '');
  }
});

test('browser workspaces keep maps and AI state separate and clear only StillTrue data', () => {
  saveMap(LOCAL_WORKSPACE, map('Signed-out draft'));
  saveMap(alice, map('Alice’s map'));
  saveMap(bob, map('Bob’s map'));
  saveAiSettings(alice, { ...defaultAiSettings(), apiKey: 'alice key' });
  writeWorkspaceItem(alice, 'review', 'alice review');
  writeWorkspaceItem(bob, 'review', 'bob review');
  records.set('other-app', 'untouched');
  records.set('stilltrue:syncState:bob', 'version');
  records.set('immunity-map:review:v1', 'old review');

  assert.equal(loadAiSettings(bob).apiKey, '');
  assert.equal(readWorkspaceItem(bob, 'review'), 'bob review');
  removeAccountWorkspace('alice');
  assert.equal(loadMap(alice), null);
  assert.equal(readWorkspaceItem(alice, 'review'), null);
  assert.equal(loadMap(bob)?.doc.title, 'Bob’s map');
  assert.equal(loadMap(LOCAL_WORKSPACE)?.doc.title, 'Signed-out draft');
  assert.equal(clearBrowserWorkspaces(), true);
  assert.deepEqual([...records], [['other-app', 'untouched']]);
});

test('each tab loads the map alongside the checkpoint for that copy', () => {
  const first = { version: 1, hash: 'server-version-one', at: '2026-11-28T10:00:00Z' };
  const second = { version: 2, hash: 'server-version-two', at: '2026-11-28T10:00:01Z' };
  saveMap(alice, map('First version'), first);
  const before = loadMap(alice);
  saveMap(alice, map('Second version'), second);
  assert.deepEqual(before, { doc: map('First version'), checkpoint: first });
  assert.deepEqual(loadMap(alice), { doc: map('Second version'), checkpoint: second });
});
