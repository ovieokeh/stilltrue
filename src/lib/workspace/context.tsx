'use client';

import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { EXPECTED_ACCOUNT } from '@/lib/auth/account';
import { announceBrowserSessionChange, browserSessionRevision } from './session';
import type { Workspace } from './storage';

export type WorkspaceRequest = (path: string, init?: RequestInit) => Promise<Response>;

interface WorkspaceScope {
  workspace: Workspace;
  isCurrent: () => boolean;
  signal: () => AbortSignal;
  request: WorkspaceRequest;
}

const Context = createContext<WorkspaceScope | null>(null);
const closed = () => new DOMException('The workspace changed.', 'AbortError');

export function WorkspaceProvider({ workspace, userId, children }: { workspace: Workspace; userId?: string; children: ReactNode }) {
  const revision = useRef(browserSessionRevision());
  const active = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    const controller = new AbortController();
    active.current = controller;
    return () => {
      controller.abort();
      active.current = null;
    };
  }, []);

  const isCurrent = useCallback(() => active.current !== null && revision.current === browserSessionRevision(), []);
  const signal = useCallback(() => {
    if (!isCurrent() || !active.current) throw closed();
    return active.current.signal;
  }, [isCurrent]);
  const request = useCallback<WorkspaceRequest>(async (path, init) => {
    const lifetime = signal();
    const combined = init?.signal && typeof AbortSignal.any === 'function'
      ? AbortSignal.any([lifetime, init.signal])
      : lifetime;
    const requestIsCurrent = () => !combined.aborted && !init?.signal?.aborted && isCurrent();
    if (!requestIsCurrent()) throw closed();
    const headers = new Headers(init?.headers);
    if (userId) headers.set(EXPECTED_ACCOUNT, userId);
    const response = await fetch(path, { ...init, headers, signal: combined, cache: 'no-store' });
    if (!requestIsCurrent()) throw closed();
    if (userId && (response.status === 401 || response.status === 409)) {
      const body = await response.clone().json().catch(() => null);
      if (!requestIsCurrent()) throw closed();
      if (body?.error?.code === 'account_changed' || body?.error?.code === 'unauthorized') {
        announceBrowserSessionChange();
        throw closed();
      }
    }
    return response;
  }, [isCurrent, signal, userId]);

  const scope = useMemo(() => ({ workspace, isCurrent, signal, request }), [workspace, isCurrent, signal, request]);
  return <Context.Provider value={scope}>{children}</Context.Provider>;
}

export function useWorkspace(): WorkspaceScope {
  const scope = useContext(Context);
  if (!scope) throw new Error('A workspace is required.');
  return scope;
}
