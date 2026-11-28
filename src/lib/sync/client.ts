import { cleanMap } from '@/lib/map/storage';
import type { MapDoc } from '@/lib/map/types';
import type { WorkspaceRequest } from '@/lib/workspace/context';

/**
 * The browser's side of syncing: what was last synced (per account), and the requests.
 * Requests carry the sign-in cookie, so the server knows whose map it is. Runs in the browser.
 */

export interface StoredMap {
  doc: MapDoc;
  version: number;
  updatedAt: string;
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

export async function fetchRemote(request: WorkspaceRequest): Promise<{ kind: 'ok'; stored: StoredMap } | { kind: 'empty' } | { kind: 'error'; error: SyncError }> {
  try {
    const response = await request('/api/sync');
    if (response.ok) return { kind: 'ok', stored: (await response.json()) as StoredMap };
    if (response.status === 404) return { kind: 'empty' };
    return { kind: 'error', error: await errorOf(response) };
  } catch {
    return { kind: 'error', error: OFFLINE };
  }
}

export async function pushRemote(
  request: WorkspaceRequest,
  doc: MapDoc,
  baseVersion: number,
): Promise<
  | { kind: 'ok'; stored: StoredMap }
  | { kind: 'conflict'; current: StoredMap | null }
  | { kind: 'error'; error: SyncError }
> {
  try {
    const response = await request('/api/sync', { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ doc, baseVersion }) });
    if (response.ok) return { kind: 'ok', stored: (await response.json()) as StoredMap };
    if (response.status === 409) {
      const body = (await response.json().catch(() => null)) as { error?: SyncError; current?: StoredMap | null } | null;
      if (body?.error?.code === 'conflict') return { kind: 'conflict', current: body.current ?? null };
      return { kind: 'error', error: body?.error ?? { code: 'unknown', message: 'Syncing failed.' } };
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

export async function getJson<T>(request: WorkspaceRequest, path: string, init?: RequestInit): Promise<T | SyncError> {
  try {
    const response = await request(path, { ...init, headers: JSON_HEADERS });
    return response.ok ? ((await response.json()) as T) : await errorOf(response);
  } catch {
    return OFFLINE;
  }
}

export const isSyncError = (value: unknown): value is SyncError =>
  !!value && typeof value === 'object' && 'code' in value && 'message' in value;

export const fetchHistory = (request: WorkspaceRequest) => getJson<{ entries: HistoryEntry[] }>(request, '/api/sync/history');
export const fetchSnapshot = (request: WorkspaceRequest, seq: number) => getJson<{ doc: MapDoc }>(request, `/api/sync/history/${seq}`);
export const restoreVersion = (request: WorkspaceRequest, seq: number) =>
  getJson<StoredMap>(request, '/api/sync/restore', { method: 'POST', body: JSON.stringify({ seq }) });
export const deleteAccountRemote = (request: WorkspaceRequest) => getJson<{ deleted: true }>(request, '/api/account', { method: 'DELETE' });
