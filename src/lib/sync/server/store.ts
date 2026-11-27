import { createHash, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { diffMaps } from '@/lib/map/diff';
import { cleanMap, isMapDoc } from '@/lib/map/storage';
import type { MapDoc } from '@/lib/map/types';

/**
 * The server's copy of one person's map, for assistants (MCP) to read.
 * Single owner for now: the map is guarded by one key, STILLTRUE_SYNC_KEY, set on the server.
 * Without that key set, syncing and MCP are off.
 *
 * Stored as JSON in STILLTRUE_DATA_DIR (default ./data; /app/data in the Docker image, on a volume).
 * Every write is also kept in history/ (index.json plus one snapshot per entry), so any version can be
 * seen or restored.
 */

export interface StoredMap {
  doc: MapDoc;
  /** Goes up by one with each write. 0 means nothing is stored yet. */
  version: number;
  updatedAt: string;
}

const dataDir = () => process.env.STILLTRUE_DATA_DIR || join(process.cwd(), 'data');
const mapFile = () => join(dataDir(), 'map.json');

export const syncEnabled = () => (process.env.STILLTRUE_SYNC_KEY ?? '').trim().length >= 24;

/** Compares in constant time, so the key can't be guessed one character at a time. */
export function keyMatches(given: string | null | undefined): boolean {
  const expected = (process.env.STILLTRUE_SYNC_KEY ?? '').trim();
  if (!syncEnabled() || !given) return false;
  const a = createHash('sha256').update(given.trim()).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function readStoredMap(): Promise<StoredMap | null> {
  try {
    const parsed = JSON.parse(await readFile(mapFile(), 'utf8')) as Partial<StoredMap>;
    if (!isMapDoc(parsed.doc) || typeof parsed.version !== 'number') return null;
    return { doc: cleanMap(parsed.doc), version: parsed.version, updatedAt: String(parsed.updatedAt ?? '') };
  } catch {
    return null;
  }
}

export type WriteResult = { ok: true; stored: StoredMap } | { ok: false; current: StoredMap | null };

/** Who made a change. */
export type ChangeSource = 'app' | 'assistant' | 'restore';

/**
 * One snapshot in the map's history. App edits close together merge into one entry
 * (an editing session), so the history reads as steps, not keystrokes.
 */
export interface HistoryEntry {
  /** 1, 2, 3… in order. */
  seq: number;
  /** The map version this snapshot is. */
  version: number;
  at: string;
  source: ChangeSource;
  /** What changed since the entry before, in plain words. */
  summary: string[];
  cards: number;
}

/** App edits within this long of the last app entry merge into it. */
const SESSION_MS = 10 * 60 * 1000;

const historyDir = () => join(dataDir(), 'history');
const indexFile = () => join(historyDir(), 'index.json');
const snapshotFile = (seq: number) => join(historyDir(), `${seq}.json`);

async function writeAtomic(file: string, text: string) {
  const temp = `${file}.tmp`;
  await writeFile(temp, text);
  await rename(temp, file);
}

export async function readHistory(): Promise<HistoryEntry[]> {
  try {
    const parsed = JSON.parse(await readFile(indexFile(), 'utf8')) as unknown;
    return Array.isArray(parsed) ? (parsed as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export async function readSnapshot(seq: number): Promise<MapDoc | null> {
  try {
    const parsed: unknown = JSON.parse(await readFile(snapshotFile(seq), 'utf8'));
    return isMapDoc(parsed) ? cleanMap(parsed) : null;
  } catch {
    return null;
  }
}

/** Adds the new version to the history, or folds it into the current app session. */
async function recordHistory(before: StoredMap | null, stored: StoredMap, source: ChangeSource, summary?: string[]) {
  await mkdir(historyDir(), { recursive: true });
  const entries = await readHistory();
  // History that starts after syncing did keeps the map as it was, so it can be restored.
  if (!entries.length && before) {
    await writeFile(snapshotFile(1), JSON.stringify(before.doc));
    entries.push({ seq: 1, version: before.version, at: before.updatedAt, source: 'app', summary: ['The map as it was when history began'], cards: before.doc.cards.length });
  }
  const last = entries.at(-1);
  const merge = !!last && source === 'app' && last.source === 'app' && Date.parse(stored.updatedAt) - Date.parse(last.at) < SESSION_MS && last.seq > 1;
  const baseDoc = merge ? await readSnapshot(last.seq - 1) : last ? await readSnapshot(last.seq) : null;
  const lines = summary ?? diffMaps(baseDoc, stored.doc).lines;
  if (!lines.length && !merge) return;
  const seq = merge ? last.seq : (last?.seq ?? 0) + 1;
  const entry: HistoryEntry = {
    seq,
    version: stored.version,
    at: stored.updatedAt,
    source,
    summary: lines.length ? lines : ['Edits that cancelled out'],
    cards: stored.doc.cards.length,
  };
  await writeAtomic(snapshotFile(seq), JSON.stringify(stored.doc));
  await writeAtomic(indexFile(), JSON.stringify(merge ? [...entries.slice(0, -1), entry] : [...entries, entry]));
}

/**
 * Saves the map if `baseVersion` is the version stored now, so a stale copy can't overwrite a newer one,
 * and records it in the history. Writes run one at a time.
 */
let queue: Promise<unknown> = Promise.resolve();
export function writeStoredMap(
  doc: MapDoc,
  baseVersion: number,
  meta: { source: ChangeSource; summary?: string[] } = { source: 'app' },
): Promise<WriteResult> {
  const run = queue.then(async (): Promise<WriteResult> => {
    const current = await readStoredMap();
    if ((current?.version ?? 0) !== baseVersion) return { ok: false, current };
    const stored: StoredMap = { doc: cleanMap(doc), version: baseVersion + 1, updatedAt: new Date().toISOString() };
    await mkdir(dataDir(), { recursive: true });
    await writeAtomic(mapFile(), JSON.stringify(stored));
    try {
      await recordHistory(current, stored, meta.source, meta.summary);
    } catch (error) {
      // The map is saved; a history hiccup shouldn't fail the write.
      console.error('[sync] history not recorded:', error);
    }
    return { ok: true, stored };
  });
  queue = run.catch(() => undefined);
  return run;
}

/** Puts an earlier version back as the newest one. Nothing is lost: the restore is itself a version. */
export async function restoreSnapshot(seq: number): Promise<WriteResult | null> {
  const [doc, entries] = await Promise.all([readSnapshot(seq), readHistory()]);
  const entry = entries.find((e) => e.seq === seq);
  if (!doc || !entry) return null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const current = await readStoredMap();
    const when = new Date(entry.at).toISOString().slice(0, 16).replace('T', ' ');
    const changes = diffMaps(current?.doc ?? null, doc).lines;
    const result = await writeStoredMap(doc, current?.version ?? 0, {
      source: 'restore',
      summary: [`Restored the map to #${seq} (${when} UTC)`, ...changes],
    });
    if (result.ok) return result;
  }
  return null;
}
