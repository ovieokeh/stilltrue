'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { MapDoc } from '@/lib/map/types';
import {
  fetchRemote,
  getSyncKey,
  getSyncState,
  hashDoc,
  pushRemote,
  setSyncKey,
  setSyncState,
  type StoredMap,
  type SyncError,
} from './client';

/** Wait this long after the last edit before sending the map. */
const PUSH_DELAY_MS = 1500;

export type SyncStatus = 'off' | 'syncing' | 'synced' | 'error' | 'conflict';

interface UseSyncArgs {
  doc: MapDoc;
  ready: boolean;
  /** The worked example is never synced. */
  isExample: boolean;
  /** Replaces the map with another copy (clears undo). */
  replaceDoc: (doc: MapDoc) => void;
}

const hasContent = (doc: MapDoc) => doc.cards.some((card) => card.text.trim()) || !!doc.tests?.length;

/**
 * Keeps this browser's map and the server's copy the same, so assistants see your real map.
 *
 * 1. With a key, the map is pulled on load and whenever the tab comes back into focus.
 *    A newer server copy replaces the local map, unless the local map has changes of its own.
 * 2. Local edits are sent shortly after they happen. The server only accepts them on top of
 *    the version this browser last saw.
 * 3. When both changed, nothing is overwritten: `conflict` holds the server copy until you choose.
 */
export function useSync({ doc, ready, isExample, replaceDoc }: UseSyncArgs) {
  const [key, setKey] = useState<string | null>(null);
  const [status, setStatus] = useState<SyncStatus>('off');
  const [error, setError] = useState<SyncError | null>(null);
  const [conflict, setConflict] = useState<StoredMap | null>(null);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const docRef = useRef(doc);
  const busy = useRef(false);

  useEffect(() => {
    docRef.current = doc;
  });

  useEffect(() => {
    setKey(getSyncKey());
    setSyncedAt(getSyncState()?.at ?? null);
  }, []);

  const remember = useCallback((stored: StoredMap) => {
    const at = new Date().toISOString();
    setSyncState({ version: stored.version, hash: hashDoc(stored.doc), at });
    setSyncedAt(at);
    setConflict(null);
    setError(null);
    setStatus('synced');
  }, []);

  const fail = useCallback((err: SyncError) => {
    setError(err);
    setStatus('error');
  }, []);

  /** True when the local map has changes the server hasn't seen. */
  const isDirty = useCallback((local: MapDoc) => {
    const state = getSyncState();
    return state ? hashDoc(local) !== state.hash : hasContent(local);
  }, []);

  const push = useCallback(
    async (activeKey: string, local: MapDoc, baseVersion: number) => {
      const result = await pushRemote(activeKey, local, baseVersion);
      if (result.kind === 'ok') return remember(result.stored);
      if (result.kind === 'error') return fail(result.error);
      // Someone else wrote first. Same content: just catch up. Otherwise ask.
      if (result.current && hashDoc(result.current.doc) === hashDoc(local)) return remember(result.current);
      if (!result.current) return push(activeKey, local, 0);
      setConflict(result.current);
      setStatus('conflict');
    },
    [fail, remember],
  );

  const pull = useCallback(
    async (activeKey: string) => {
      if (busy.current) return;
      busy.current = true;
      setStatus((current) => (current === 'conflict' ? current : 'syncing'));
      try {
        const local = docRef.current;
        const result = await fetchRemote(activeKey);
        if (result.kind === 'error') return fail(result.error);
        if (result.kind === 'empty') {
          if (hasContent(local)) await push(activeKey, local, 0);
          else setStatus('synced');
          return;
        }
        const { stored } = result;
        const state = getSyncState();
        if (state?.version === stored.version || hashDoc(stored.doc) === hashDoc(local)) {
          if (hashDoc(stored.doc) === hashDoc(local)) remember(stored);
          else setStatus('synced');
          return;
        }
        if (!isDirty(local)) {
          replaceDoc(stored.doc);
          remember(stored);
          return;
        }
        setConflict(stored);
        setStatus('conflict');
      } finally {
        busy.current = false;
      }
    },
    [fail, isDirty, push, remember, replaceDoc],
  );

  // Pull on load, and when the tab comes back.
  useEffect(() => {
    if (!ready || isExample || !key) return;
    void pull(key);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void pull(key);
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [isExample, key, pull, ready]);

  // Push local edits after a short pause.
  useEffect(() => {
    if (!ready || isExample || !key || conflict || !isDirty(doc)) return;
    const timer = window.setTimeout(() => {
      // Check again: a pull may have sent or replaced the map while this waited.
      if (busy.current || !isDirty(docRef.current)) return;
      busy.current = true;
      setStatus('syncing');
      void push(key, docRef.current, getSyncState()?.version ?? 0).finally(() => {
        busy.current = false;
      });
    }, PUSH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [conflict, doc, isDirty, isExample, key, push, ready]);

  /** Saves a key and syncs right away. Returns an error to show, or null. */
  const connect = useCallback(async (next: string): Promise<SyncError | null> => {
    const trimmed = next.trim();
    const check = await fetchRemote(trimmed);
    if (check.kind === 'error') return check.error;
    setSyncKey(trimmed);
    setSyncState(null);
    setKey(trimmed);
    return null;
  }, []);

  /** Stops syncing on this device. The server copy stays. */
  const disconnect = useCallback(() => {
    setSyncKey(null);
    setSyncState(null);
    setKey(null);
    setConflict(null);
    setError(null);
    setSyncedAt(null);
    setStatus('off');
  }, []);

  /** Settles a conflict: take the server copy, or send this one over it. */
  const resolve = useCallback(
    async (keep: 'server' | 'local') => {
      if (!conflict || !key) return;
      if (keep === 'server') {
        replaceDoc(conflict.doc);
        remember(conflict);
        return;
      }
      setStatus('syncing');
      await push(key, docRef.current, conflict.version);
    },
    [conflict, key, push, remember, replaceDoc],
  );

  /** Pulls the server copy now, e.g. after a restore. */
  const refresh = useCallback(async () => {
    if (key) await pull(key);
  }, [key, pull]);

  return { key, status: key ? status : ('off' as const), error, conflict, syncedAt, connect, disconnect, resolve, refresh };
}

export type SyncApi = ReturnType<typeof useSync>;
