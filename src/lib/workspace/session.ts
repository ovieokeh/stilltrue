'use client';

import { createId } from '@/lib/id';

const SESSION_CHANGE = 'stilltrue:workspace-session-change';
let revision = '';

export function browserSessionRevision(): string {
  try {
    const shared = localStorage.getItem(SESSION_CHANGE) ?? '';
    return revision ? `${revision}:${shared}` : shared;
  } catch {
    return revision;
  }
}

/** Give other tabs a reason to stop work and check the session cookie again. */
export function announceBrowserSessionChange() {
  revision = createId();
  try {
    localStorage.setItem(SESSION_CHANGE, revision);
  } catch {
    // This tab can still refresh when storage is unavailable.
  }
  window.dispatchEvent(new Event(SESSION_CHANGE));
}

export function onBrowserSessionChange(refresh: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null) revision = createId();
    if (event.key === SESSION_CHANGE || event.key === null) refresh();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(SESSION_CHANGE, refresh);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(SESSION_CHANGE, refresh);
  };
}
