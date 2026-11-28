'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { authClient } from '@/lib/auth/client';
import { createBlankMap } from '@/lib/map/seed';
import type { MapDoc } from '@/lib/map/types';
import {
  deleteAccountRemote,
  fetchRemote,
  forgetOldSyncKey,
  getMapOwner,
  getSyncState,
  hashDoc,
  isSyncError,
  pushRemote,
  setMapOwner,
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

const hasContent = (doc: MapDoc) =>
  !!doc.title.trim() || !!doc.coach?.notes.trim() || doc.cards.some((card) => card.text.trim()) || !!doc.tests?.length;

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
export function useSync({ doc, ready, isExample, replaceDoc }: UseSyncArgs) {
  const session = authClient.useSession();
  const userId = session.data?.user.id ?? null;
  const [status, setStatus] = useState<SyncStatus>('off');
  const [error, setError] = useState<SyncError | null>(null);
  const [conflict, setConflict] = useState<StoredMap | null>(null);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const docRef = useRef(doc);
  const busy = useRef(false);

  const conflictRef = useRef(conflict);
  useEffect(() => {
    docRef.current = doc;
    conflictRef.current = conflict;
  });

  useEffect(() => forgetOldSyncKey(), []);
  useEffect(() => {
    setSyncedAt(userId ? (getSyncState(userId)?.at ?? null) : null);
    setConflict(null);
    setError(null);
  }, [userId]);

  const remember = useCallback((user: string, stored: StoredMap) => {
    const at = new Date().toISOString();
    setSyncState(user, { version: stored.version, hash: hashDoc(stored.doc), at });
    setMapOwner(user);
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
  const isDirty = useCallback((user: string, local: MapDoc) => {
    const state = getSyncState(user);
    return state ? hashDoc(local) !== state.hash : hasContent(local);
  }, []);

  const push = useCallback(
    async (user: string, local: MapDoc, baseVersion: number) => {
      const result = await pushRemote(local, baseVersion);
      if (result.kind === 'ok') return remember(user, result.stored);
      if (result.kind === 'error') return fail(result.error);
      // Someone else wrote first. Same content: just catch up. Otherwise ask.
      if (result.current && hashDoc(result.current.doc) === hashDoc(local)) return remember(user, result.current);
      if (!result.current) return push(user, local, 0);
      setConflict(result.current);
      setStatus('conflict');
    },
    [fail, remember],
  );

  const pull = useCallback(
    async (user: string) => {
      if (busy.current) return;
      busy.current = true;
      setStatus((current) => (current === 'conflict' ? current : 'syncing'));
      try {
        const local = docRef.current;
        const result = await fetchRemote();
        if (result.kind === 'error') return fail(result.error);
        const owner = getMapOwner();
        if (result.kind === 'empty') {
          // This device's map came from another account: ask before putting it in this one.
          if (owner && owner !== user) {
            setConflict({ doc: createBlankMap(), version: 0, updatedAt: '' });
            setStatus('conflict');
            return;
          }
          if (!hasContent(local)) return setStatus('synced');
          await push(user, local, 0);
          return;
        }
        const { stored } = result;
        if (hashDoc(stored.doc) === hashDoc(local)) return remember(user, stored);
        if (!owner || owner === user) {
          if (getSyncState(user)?.version === stored.version) return setStatus('synced');
          if (!isDirty(user, local)) {
            replaceDoc(stored.doc);
            return remember(user, stored);
          }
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
    if (!ready || isExample || !userId) return;
    void pull(userId);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void pull(userId);
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [isExample, pull, ready, userId]);

  // Push local edits after a short pause.
  useEffect(() => {
    if (!ready || isExample || !userId || conflict || !isDirty(userId, doc)) return;
    const timer = window.setTimeout(() => {
      // Check again: a pull may have sent or replaced the map, or found a conflict, while this waited.
      if (busy.current || conflictRef.current || !isDirty(userId, docRef.current)) return;
      // A map from another account waits for the pull to ask first.
      const owner = getMapOwner();
      if (owner && owner !== userId) return;
      busy.current = true;
      setStatus('syncing');
      void push(userId, docRef.current, getSyncState(userId)?.version ?? 0).finally(() => {
        busy.current = false;
      });
    }, PUSH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [conflict, doc, isDirty, isExample, push, ready, userId]);

  /** Signs out on this device. The map stays here, and the account's copy stays on the server. */
  const signOut = useCallback(async () => {
    await authClient.signOut();
    setConflict(null);
    setError(null);
    setSyncedAt(null);
    setStatus('off');
  }, []);

  /**
   * Deletes the account, its map and history from the server, then signs out here.
   * The local copy still needs permission before syncing to another account.
   */
  const deleteAccount = useCallback(async (): Promise<string | null> => {
    if (!userId) return null;
    const result = await deleteAccountRemote();
    if (isSyncError(result)) return result.message;
    setSyncState(userId, null);
    if (!getMapOwner() && hasContent(docRef.current)) setMapOwner(userId);
    await signOut();
    return null;
  }, [signOut, userId]);

  /** Settles a conflict: take the server copy, or send this one over it. */
  const resolve = useCallback(
    async (keep: 'server' | 'local') => {
      if (!conflict || !userId) return;
      if (keep === 'server') {
        replaceDoc(conflict.doc);
        remember(userId, conflict);
        return;
      }
      setStatus('syncing');
      await push(userId, docRef.current, conflict.version);
    },
    [conflict, push, remember, replaceDoc, userId],
  );

  /** Pulls the server copy now, e.g. after a restore. */
  const refresh = useCallback(async () => {
    if (userId) await pull(userId);
  }, [pull, userId]);

  return {
    /** The signed-in account, or null. */
    user: session.data?.user ?? null,
    /** True until the browser knows whether someone is signed in. */
    checking: session.isPending,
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
