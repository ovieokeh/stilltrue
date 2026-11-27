import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { MapDoc } from '../../map/types';
import { readHistory, readSnapshot, readStoredMap, restoreSnapshot, writeStoredMap } from './store';

let dir = '';
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'stilltrue-store-'));
  process.env.STILLTRUE_DATA_DIR = dir;
});
after(async () => {
  await rm(dir, { recursive: true, force: true });
});

const map = (title: string, texts: string[]): MapDoc => ({
  version: 1,
  title,
  cards: texts.map((text, i) => ({ id: `c${i}`, col: 1, ord: i, text })),
  links: [],
});

test('versions, app sessions, assistant changes and restores all land in the history', async () => {
  // First save: one entry.
  assert.equal((await writeStoredMap(map('A', ['one']), 0, { source: 'app' })).ok, true);
  // A stale write is refused.
  assert.equal((await writeStoredMap(map('A', ['stale']), 0, { source: 'app' })).ok, false);
  // App edits close together merge into the session after the first entry…
  await writeStoredMap(map('A', ['one', 'two']), 1, { source: 'app' });
  await writeStoredMap(map('A', ['one', 'two', 'three']), 2, { source: 'app' });
  let history = await readHistory();
  assert.equal(history.length, 2);
  assert.deepEqual(history[1].summary, ['Added to Instead: “two”', 'Added to Instead: “three”']);

  // …while an assistant change is its own entry.
  await writeStoredMap(map('A', ['one', 'two', 'three', 'four']), 3, { source: 'assistant' });
  history = await readHistory();
  assert.equal(history.length, 3);
  assert.equal(history[2].source, 'assistant');

  // Restoring #1 is a new version, and the snapshot it came from is untouched.
  const restored = await restoreSnapshot(1);
  assert.equal(restored?.ok, true);
  assert.deepEqual((await readStoredMap())!.doc.cards.map((c) => c.text), ['one']);
  history = await readHistory();
  assert.equal(history.length, 4);
  assert.equal(history[3].source, 'restore');
  assert.match(history[3].summary[0], /^Restored the map to #1/);
  assert.deepEqual((await readSnapshot(3))!.cards.map((c) => c.text), ['one', 'two', 'three', 'four']);
  assert.equal(await restoreSnapshot(99), null);
});
