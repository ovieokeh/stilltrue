import { createHash, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { cleanMap, isMapDoc } from '@/lib/map/storage';
import type { MapDoc } from '@/lib/map/types';

/**
 * The server's copy of one person's map, for assistants (MCP) to read.
 * Single owner for now: the map is guarded by one key, STILLTRUE_SYNC_KEY, set on the server.
 * Without that key set, syncing and MCP are off.
 *
 * Stored as JSON in STILLTRUE_DATA_DIR (default ./data; /app/data in the Docker image, on a volume).
 * Each write keeps the previous copy beside it, as a cheap undo for the whole file.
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

/**
 * Saves the map if `baseVersion` is the version stored now, so a stale copy can't overwrite a newer one.
 * Writes run one at a time.
 */
let queue: Promise<unknown> = Promise.resolve();
export function writeStoredMap(doc: MapDoc, baseVersion: number): Promise<WriteResult> {
  const run = queue.then(async (): Promise<WriteResult> => {
    const current = await readStoredMap();
    if ((current?.version ?? 0) !== baseVersion) return { ok: false, current };
    const stored: StoredMap = { doc: cleanMap(doc), version: baseVersion + 1, updatedAt: new Date().toISOString() };
    await mkdir(dataDir(), { recursive: true });
    if (current) await writeFile(join(dataDir(), 'map.previous.json'), JSON.stringify(current));
    const temp = `${mapFile()}.tmp`;
    await writeFile(temp, JSON.stringify(stored));
    await rename(temp, mapFile());
    return { ok: true, stored };
  });
  queue = run.catch(() => undefined);
  return run;
}
