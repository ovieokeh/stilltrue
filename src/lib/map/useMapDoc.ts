'use client';

import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { historyReducer, initialHistory, type HistoryMeta } from './history';
import type { MapAction } from './reducer';
import { createBlankMap, createExampleMap } from './seed';
import { loadMap, saveMap, type MapCheckpoint } from './storage';
import type { MapDoc } from './types';
import { useWorkspace } from '../workspace/context';

export type MapDispatch = (action: MapAction, meta?: HistoryMeta) => void;
export type HistoryListener = (kind: 'undo' | 'redo', meta: HistoryMeta) => void;

/**
 * The map document with undo/redo, loaded from and saved to this browser.
 *
 * - `ready` is false until the saved map has been read.
 * - `/map?example` loads the worked example and does not save it.
 * - `importDoc` replaces the map (clearing history) and always saves it.
 * - `onHistory` hears about each undo/redo, with the step's meta.
 */
export function useMapDoc({ onHistory }: { onHistory?: HistoryListener } = {}) {
  const { workspace, isCurrent } = useWorkspace();
  const [state, send] = useReducer(historyReducer, undefined, () => initialHistory(createBlankMap()));
  const [ready, setReady] = useState(false);
  const [isExample, setIsExample] = useState(false);
  const stateRef = useRef(state);
  const listenerRef = useRef(onHistory);
  const doc = state.present;
  const lastSaved = useRef(doc);
  const checkpoint = useRef<MapCheckpoint | null>(null);

  useLayoutEffect(() => {
    stateRef.current = state;
    listenerRef.current = onHistory;
  });

  useEffect(() => {
    const example = new URLSearchParams(window.location.search).has('example');
    const saved = example ? null : loadMap(workspace);
    const initial = example ? createExampleMap() : saved?.doc;
    checkpoint.current = saved?.checkpoint ?? null;
    if (initial) lastSaved.current = initial;
    if (initial) send({ type: 'reset', doc: initial });
    setIsExample(example);
    setReady(true);
  }, [workspace]);

  useLayoutEffect(() => {
    if (!ready || isExample || doc === lastSaved.current || !isCurrent()) return;
    saveMap(workspace, doc, checkpoint.current);
    lastSaved.current = doc;
  }, [doc, ready, isExample, isCurrent, workspace]);

  const saveCheckpoint = useCallback((next: MapCheckpoint, current: MapDoc) => {
    if (!isCurrent()) return;
    const previous = checkpoint.current;
    checkpoint.current = next;
    // A focus refresh of the same version must not overwrite another tab's newer local edits.
    if (current === lastSaved.current && previous?.version === next.version && previous.hash === next.hash) return;
    saveMap(workspace, current, next);
    lastSaved.current = current;
  }, [isCurrent, workspace]);

  const dispatch: MapDispatch = useCallback((action, meta) => {
    if (action.type === 'replace') send({ type: 'reset', doc: action.doc });
    else send({ type: 'apply', action, meta });
  }, []);

  const undo = useCallback(() => {
    const entry = stateRef.current.past.at(-1);
    if (!entry) return;
    send({ type: 'undo' });
    listenerRef.current?.('undo', entry.meta);
  }, []);

  const redo = useCallback(() => {
    const entry = stateRef.current.future.at(-1);
    if (!entry) return;
    send({ type: 'redo' });
    listenerRef.current?.('redo', entry.meta);
  }, []);

  const importDoc = useCallback(
    (next: MapDoc) => {
      if (!isCurrent()) return;
      send({ type: 'reset', doc: next });
      if (isExample) {
        window.history.replaceState(null, '', '/map');
        setIsExample(false);
      }
    },
    [isExample, isCurrent],
  );

  return {
    doc,
    dispatch,
    ready,
    isExample,
    importDoc,
    checkpoint,
    saveCheckpoint,
    undo,
    redo,
    undoLabel: state.past.at(-1)?.meta.label ?? null,
    redoLabel: state.future.at(-1)?.meta.label ?? null,
  };
}
