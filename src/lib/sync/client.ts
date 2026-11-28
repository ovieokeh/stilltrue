import { cleanMap } from '@/lib/map/storage';
import type { MapDoc } from '@/lib/map/types';

/**
 * The browser's side of syncing: what was last synced (per account), and the requests.
 * Requests carry the sign-in cookie, so the server knows whose map it is. Runs in the browser.
 */

export interface StoredMap {
  doc: MapDoc;
  version: number;
  updatedAt: string;
}

/** The server version and content hash this browser last synced, for one account. */
export interface SyncState {
  version: number;
  hash: string;
  at: string;
}

const stateKey = (userId: string) => `stilltrue:syncState:${userId}`;

export function getSyncState(userId: string): SyncState | null {
  try {
    const raw = localStorage.getItem(stateKey(userId));
    return raw ? (JSON.parse(raw) as SyncState) : null;
  } catch {
    return null;
  }
}

export function setSyncState(userId: string, state: SyncState | null) {
  try {
    if (state) localStorage.setItem(stateKey(userId), JSON.stringify(state));
    else localStorage.removeItem(stateKey(userId));
  } catch {
    // Storage unavailable: syncing still works for this visit.
  }
}

/** The account this device's map was last synced with, so another account doesn't silently inherit it. */
export function getMapOwner(): string | null {
  try {
    return localStorage.getItem('stilltrue:mapOwner');
  } catch {
    return null;
  }
}

export function setMapOwner(userId: string) {
  try {
    localStorage.setItem('stilltrue:mapOwner', userId);
  } catch {
    // Storage unavailable.
  }
}

/** Removes what the pre-accounts version stored (a shared key and one sync state). */
export function forgetOldSyncKey() {
  try {
    localStorage.removeItem('stilltrue:syncKey');
    localStorage.removeItem('stilltrue:syncState');
  } catch {
    // Nothing to do.
  }
}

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

async function errorOf(response: Response): Promise<SyncError> {
  const body = (await response.json().catch(() => null)) as { error?: SyncError } | null;
  return body?.error ?? { code: 'unknown', message: 'Syncing failed.' };
}

const OFFLINE: SyncError = { code: 'offline', message: 'You seem to be offline.' };
const JSON_HEADERS = { 'Content-Type': 'application/json' };

export async function fetchRemote(): Promise<{ kind: 'ok'; stored: StoredMap } | { kind: 'empty' } | { kind: 'error'; error: SyncError }> {
  try {
    const response = await fetch('/api/sync', { cache: 'no-store' });
    if (response.ok) return { kind: 'ok', stored: (await response.json()) as StoredMap };
    if (response.status === 404) return { kind: 'empty' };
    return { kind: 'error', error: await errorOf(response) };
  } catch {
    return { kind: 'error', error: OFFLINE };
  }
}

export async function pushRemote(
  doc: MapDoc,
  baseVersion: number,
): Promise<
  | { kind: 'ok'; stored: StoredMap }
  | { kind: 'conflict'; current: StoredMap | null }
  | { kind: 'error'; error: SyncError }
> {
  try {
    const response = await fetch('/api/sync', { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ doc, baseVersion }) });
    if (response.ok) return { kind: 'ok', stored: (await response.json()) as StoredMap };
    if (response.status === 409) {
      const body = (await response.json().catch(() => null)) as { current?: StoredMap | null } | null;
      return { kind: 'conflict', current: body?.current ?? null };
    }
    return { kind: 'error', error: await errorOf(response) };
  } catch {
    return { kind: 'error', error: OFFLINE };
  }
}

/** One version in the server's history (see sync/server/store.ts). */
export interface HistoryEntry {
  seq: number;
  version: number;
  at: string;
  source: 'app' | 'assistant' | 'restore';
  summary: string[];
  cards: number;
}

async function getJson<T>(path: string, init?: RequestInit): Promise<T | SyncError> {
  try {
    const response = await fetch(path, { ...init, headers: JSON_HEADERS, cache: 'no-store' });
    return response.ok ? ((await response.json()) as T) : await errorOf(response);
  } catch {
    return OFFLINE;
  }
}

export const isSyncError = (value: unknown): value is SyncError =>
  !!value && typeof value === 'object' && 'code' in value && 'message' in value;

export const fetchHistory = () => getJson<{ entries: HistoryEntry[] }>('/api/sync/history');
export const fetchSnapshot = (seq: number) => getJson<{ doc: MapDoc }>(`/api/sync/history/${seq}`);
export const restoreVersion = (seq: number) => getJson<StoredMap>('/api/sync/restore', { method: 'POST', body: JSON.stringify({ seq }) });
export const deleteAccountRemote = () => getJson<{ deleted: true }>('/api/account', { method: 'DELETE' });
