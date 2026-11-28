'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { signOutAccount } from '@/lib/auth/client';
import { createBlankMap } from '@/lib/map/seed';
import { hasMapContent, type MapCheckpoint } from '@/lib/map/storage';
import type { MapDoc } from '@/lib/map/types';
import { useWorkspace } from '@/lib/workspace/context';
import { announceBrowserSessionChange } from '@/lib/workspace/session';
import { removeAccountWorkspace } from '@/lib/workspace/storage';
import {
  deleteAccountRemote,
  fetchRemote,
  forgetOldSyncKey,
  hashDoc,
  isSyncError,
  pushRemote,
  type StoredMap,
  type SyncError,
} from './client';

/** Wait this long after the last edit before sending the map. */
const PUSH_DELAY_MS = 1500;

export type SyncStatus = 'off' | 'syncing' | 'synced' | 'error' | 'conflict';

interface UseSyncArgs {
  user: { id: string; email: string } | null;
  doc: MapDoc;
  ready: boolean;
  /** The worked example is never synced. */
  isExample: boolean;
  checkpoint: RefObject<MapCheckpoint | null>;
  saveCheckpoint: (checkpoint: MapCheckpoint, doc: MapDoc) => void;
  /** Replaces the map with another copy (clears undo). */
  replaceDoc: (doc: MapDoc) => void;
}

/**
 * Keeps this browser's map and the signed-in account's copy the same, across devices and for assistants.
 * Signed out, the map stays only in this browser.
 *
 * 1. Signed in, the map is pulled on load and whenever the tab comes back into focus.
 *    A newer server copy replaces the local map, unless the local map has changes of its own.
 * 2. Local edits are sent shortly after they happen. The server only accepts them on top of
 *    the version this browser last saw.
 * 3. When both changed, nothing is overwritten: `conflict` holds the server copy until you choose.
 */
export function useSync({ user, doc, ready, isExample, replaceDoc, checkpoint, saveCheckpoint }: UseSyncArgs) {
  const { isCurrent, request, signal } = useWorkspace();
  const userId = user?.id ?? null;
  const [status, setStatus] = useState<SyncStatus>('off');
  const [error, setError] = useState<SyncError | null>(null);
  const [conflict, setConflict] = useState<StoredMap | null>(null);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const docRef = useRef(doc);
  const busy = useRef(false);
  const lastAttempted = useRef<MapDoc | null>(null);

  const conflictRef = useRef(conflict);
  useLayoutEffect(() => {
    docRef.current = doc;
    conflictRef.current = conflict;
  });

  useEffect(() => forgetOldSyncKey(), []);

  const remember = useCallback((stored: StoredMap, local = docRef.current) => {
    const at = new Date().toISOString();
    saveCheckpoint({ version: stored.version, hash: hashDoc(stored.doc), at }, local);
    setSyncedAt(at);
    setConflict(null);
    setError(null);
    setStatus('synced');
  }, [saveCheckpoint]);

  const fail = useCallback((err: SyncError) => {
    setError(err);
    setStatus('error');
  }, []);

  /** True when the local map has changes the server hasn't seen. */
  const isDirty = useCallback((local: MapDoc) => {
    const state = checkpoint.current;
    return state ? hashDoc(local) !== state.hash : hasMapContent(local);
  }, [checkpoint]);

  const push = useCallback(
    async (local: MapDoc, baseVersion: number) => {
      lastAttempted.current = local;
      let result = await pushRemote(request, local, baseVersion);
      if (!isCurrent()) return;
      if (result.kind === 'conflict' && !result.current && baseVersion !== 0) {
        result = await pushRemote(request, local, 0);
        if (!isCurrent()) return;
      }
      if (result.kind === 'ok') return remember(result.stored);
      if (result.kind === 'error') return fail(result.error);
      // Someone else wrote first. Same content: just catch up. Otherwise ask.
      if (result.current && hashDoc(result.current.doc) === hashDoc(local)) return remember(result.current);
      setConflict(result.current ?? { doc: createBlankMap(), version: 0, updatedAt: '' });
      setStatus('conflict');
    },
    [fail, isCurrent, remember, request],
  );

  const pull = useCallback(
    async () => {
      if (busy.current || !isCurrent()) return;
      busy.current = true;
      setStatus((current) => (current === 'conflict' ? current : 'syncing'));
      try {
        const result = await fetchRemote(request);
        if (!isCurrent()) return;
        const local = docRef.current;
        if (result.kind === 'error') return fail(result.error);
        if (result.kind === 'empty') {
          if (!hasMapContent(local)) return setStatus('synced');
          await push(local, 0);
          return;
        }
        const { stored } = result;
        const serverHash = hashDoc(stored.doc);
        if (serverHash === hashDoc(local)) return remember(stored);
        if (checkpoint.current?.version === stored.version && checkpoint.current.hash === serverHash) return setStatus('synced');
        if (!isDirty(local)) {
          replaceDoc(stored.doc);
          return remember(stored, stored.doc);
        }
        setConflict(stored);
        setStatus('conflict');
      } finally {
        busy.current = false;
      }
    },
    [checkpoint, fail, isCurrent, isDirty, push, remember, replaceDoc, request],
  );

  // Pull on load, and when the tab comes back.
  useEffect(() => {
    if (!ready || isExample || !userId) return;
    setSyncedAt(checkpoint.current?.at ?? null);
    void pull();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void pull();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [checkpoint, isExample, pull, ready, userId]);

  // Push local edits after a short pause.
  useEffect(() => {
    if (!ready || isExample || !userId || conflict || status === 'syncing' || !isDirty(doc)) return;
    if (status === 'error' && lastAttempted.current === doc) return;
    const timer = window.setTimeout(() => {
      if (!isCurrent() || busy.current || conflictRef.current || !isDirty(docRef.current)) return;
      busy.current = true;
      setStatus('syncing');
      void push(docRef.current, checkpoint.current?.version ?? 0).finally(() => {
        busy.current = false;
      });
    }, PUSH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [checkpoint, conflict, doc, isCurrent, isDirty, isExample, push, ready, status, userId]);

  /** Signs out on this device. The map stays here, and the account's copy stays on the server. */
  const signOut = useCallback(async () => {
    if (!userId) return null;
    if (!isCurrent()) return 'The workspace changed.';
    return signOutAccount(userId, signal());
  }, [isCurrent, signal, userId]);

  /**
   * Deletes the server account and its browser workspace, then checks the session again.
   */
  const deleteAccount = useCallback(async (): Promise<string | null> => {
    if (!userId || !isCurrent()) return 'The workspace changed.';
    const result = await deleteAccountRemote(request);
    if (!isCurrent()) return 'The workspace changed.';
    if (isSyncError(result)) return result.message;
    removeAccountWorkspace(userId);
    announceBrowserSessionChange();
    return null;
  }, [isCurrent, request, userId]);

  /** Settles a conflict: take the server copy, or send this one over it. */
  const resolve = useCallback(
    async (keep: 'server' | 'local') => {
      if (!conflict || !userId || !isCurrent() || busy.current) return;
      if (keep === 'server') {
        replaceDoc(conflict.doc);
        remember(conflict, conflict.doc);
        return;
      }
      busy.current = true;
      setStatus('syncing');
      try {
        await push(docRef.current, conflict.version);
      } finally {
        busy.current = false;
      }
    },
    [conflict, isCurrent, push, remember, replaceDoc, userId],
  );

  /** Pulls the server copy now, e.g. after a restore. */
  const refresh = useCallback(async () => {
    if (userId) await pull();
  }, [pull, userId]);

  return {
    /** The signed-in account, or null. */
    user,
    status: userId ? status : ('off' as const),
    error,
    conflict,
    syncedAt,
    signOut,
    deleteAccount,
    resolve,
    refresh,
  };
}

export type SyncApi = ReturnType<typeof useSync>;
