import { cleanMap } from '@/lib/map/storage';
import type { MapDoc } from '@/lib/map/types';

/**
 * The browser's side of syncing: the key, what was last synced, and the two requests.
 * Everything here runs in the browser.
 */

export interface StoredMap {
  doc: MapDoc;
  version: number;
  updatedAt: string;
}

/** The server version and content hash this browser last synced. */
export interface SyncState {
  version: number;
  hash: string;
  at: string;
}

const KEY = 'stilltrue:syncKey';
const STATE = 'stilltrue:syncState';

function read<T>(name: string, parse: (raw: string) => T): T | null {
  try {
    const raw = localStorage.getItem(name);
    return raw ? parse(raw) : null;
  } catch {
    return null;
  }
}

function write(name: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(name);
    else localStorage.setItem(name, value);
  } catch {
    // Storage unavailable: syncing still works for this visit.
  }
}

export const getSyncKey = () => read(KEY, (raw) => raw);
export const setSyncKey = (key: string | null) => write(KEY, key);
export const getSyncState = () => read(STATE, (raw) => JSON.parse(raw) as SyncState);
export const setSyncState = (state: SyncState | null) => write(STATE, state && JSON.stringify(state));

/** A short fingerprint of the map's content (FNV-1a), to tell whether it changed since the last sync. */
export function hashDoc(doc: MapDoc): string {
  const text = JSON.stringify(cleanMap(doc));
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export type SyncError = { code: string; message: string };

const headers = (key: string) => ({ Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' });

async function errorOf(response: Response): Promise<SyncError> {
  const body = (await response.json().catch(() => null)) as { error?: SyncError } | null;
  return body?.error ?? { code: 'unknown', message: 'Syncing failed.' };
}

export async function fetchRemote(
  key: string,
): Promise<{ kind: 'ok'; stored: StoredMap } | { kind: 'empty' } | { kind: 'error'; error: SyncError }> {
  try {
    const response = await fetch('/api/sync', { headers: headers(key), cache: 'no-store' });
    if (response.ok) return { kind: 'ok', stored: (await response.json()) as StoredMap };
    if (response.status === 404) return { kind: 'empty' };
    return { kind: 'error', error: await errorOf(response) };
  } catch {
    return { kind: 'error', error: { code: 'offline', message: 'You seem to be offline.' } };
  }
}

export async function pushRemote(
  key: string,
  doc: MapDoc,
  baseVersion: number,
): Promise<
  | { kind: 'ok'; stored: StoredMap }
  | { kind: 'conflict'; current: StoredMap | null }
  | { kind: 'error'; error: SyncError }
> {
  try {
    const response = await fetch('/api/sync', {
      method: 'PUT',
      headers: headers(key),
      body: JSON.stringify({ doc, baseVersion }),
    });
    if (response.ok) return { kind: 'ok', stored: (await response.json()) as StoredMap };
    if (response.status === 409) {
      const body = (await response.json().catch(() => null)) as { current?: StoredMap | null } | null;
      return { kind: 'conflict', current: body?.current ?? null };
    }
    return { kind: 'error', error: await errorOf(response) };
  } catch {
    return { kind: 'error', error: { code: 'offline', message: 'You seem to be offline.' } };
  }
}

/** The address to paste into ChatGPT or Claude as a custom connector. The key is part of it. */
export const connectorUrl = (key: string) => `${window.location.origin}/api/mcp/${encodeURIComponent(key)}`;

/** One version in the server's history (see sync/server/store.ts). */
export interface HistoryEntry {
  seq: number;
  version: number;
  at: string;
  source: 'app' | 'assistant' | 'restore';
  summary: string[];
  cards: number;
}

async function getJson<T>(key: string, path: string, init?: RequestInit): Promise<T | SyncError> {
  try {
    const response = await fetch(path, { ...init, headers: headers(key), cache: 'no-store' });
    return response.ok ? ((await response.json()) as T) : await errorOf(response);
  } catch {
    return { code: 'offline', message: 'You seem to be offline.' };
  }
}

export const isSyncError = (value: unknown): value is SyncError =>
  !!value && typeof value === 'object' && 'code' in value && 'message' in value;

export const fetchHistory = (key: string) => getJson<{ entries: HistoryEntry[] }>(key, '/api/sync/history');
export const fetchSnapshot = (key: string, seq: number) => getJson<{ doc: MapDoc }>(key, `/api/sync/history/${seq}`);
export const restoreVersion = (key: string, seq: number) =>
  getJson<StoredMap>(key, '/api/sync/restore', { method: 'POST', body: JSON.stringify({ seq }) });
