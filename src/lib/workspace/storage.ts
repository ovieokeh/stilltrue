export const LOCAL_WORKSPACE = 'local';
export type Workspace = typeof LOCAL_WORKSPACE | `account:${string}`;
type Item = 'map' | 'review' | 'ai' | 'lastBackup';

const PREFIX = 'stilltrue:workspace:v1:';
const LEGACY_MAP = 'immunity-map:map:v1';
const LEGACY_OWNER = 'stilltrue:mapOwner';
const LEGACY_KEYS = new Set([
  LEGACY_MAP, LEGACY_OWNER, 'immunity-map:review:v1', 'immunity-map:ai:v1', 'stilltrue:lastBackup',
  'stilltrue:syncKey', 'stilltrue:syncState',
]);
const ITEMS: Item[] = ['map', 'review', 'ai', 'lastBackup'];

export const accountWorkspace = (userId: string): Workspace => `account:${encodeURIComponent(userId)}`;
const itemKey = (workspace: Workspace, item: Item) => `${PREFIX}${workspace}:${item}`;

export function readWorkspaceItem(workspace: Workspace, item: Item): string | null {
  try {
    return localStorage.getItem(itemKey(workspace, item));
  } catch {
    return null;
  }
}

export function writeWorkspaceItem(workspace: Workspace, item: Item, value: string | null): void {
  try {
    const key = itemKey(workspace, item);
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage may be disabled or full. The workspace still works for this visit.
  }
}

/** Move the old map only into its recorded workspace. Old reviews and keys have no owner marker. */
export function readWorkspaceMap(workspace: Workspace): string | null {
  const saved = readWorkspaceItem(workspace, 'map');
  try {
    const owner = localStorage.getItem(LEGACY_OWNER);
    if ((owner ? accountWorkspace(owner) : LOCAL_WORKSPACE) !== workspace) return saved;
    const legacy = localStorage.getItem(LEGACY_MAP);
    if (legacy === null) return saved;
    if (saved !== null && saved !== legacy) return saved;
    try {
      localStorage.setItem(itemKey(workspace, 'map'), legacy);
      localStorage.removeItem(LEGACY_MAP);
      // Keep the marker so an old tab cannot repopulate the shared key as an unowned map.
    } catch {
      // Keep the only copy if there isn't room to move it.
    }
    return legacy;
  } catch {
    return saved;
  }
}

export function removeAccountWorkspace(userId: string) {
  const workspace = accountWorkspace(userId);
  for (const item of ITEMS) writeWorkspaceItem(workspace, item, null);
  try {
    localStorage.removeItem(`stilltrue:syncState:${userId}`);
    if (localStorage.getItem(LEGACY_OWNER) === userId) localStorage.removeItem(LEGACY_MAP);
  } catch {
    // Storage may be disabled.
  }
}

/** Remove StillTrue workspace data without affecting other apps on the same origin. */
export function clearBrowserWorkspaces(): boolean {
  try {
    for (let index = localStorage.length - 1; index >= 0; index--) {
      const key = localStorage.key(index);
      if (key && (key.startsWith(PREFIX) || key.startsWith('stilltrue:syncState:') || LEGACY_KEYS.has(key))) {
        localStorage.removeItem(key);
      }
    }
    return true;
  } catch {
    return false;
  }
}
