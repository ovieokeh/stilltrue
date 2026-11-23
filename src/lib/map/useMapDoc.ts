'use client';

import { useCallback, useEffect, useReducer, useState } from 'react';
import { mapReducer } from './reducer';
import { createBlankMap, createExampleMap } from './seed';
import { loadMap, saveMap } from './storage';
import type { MapDoc } from './types';

const SAVE_DELAY_MS = 200;

/**
 * The map document, loaded from and saved to this browser.
 *
 * - `ready` is false until the saved map has been read,
 *   so the board never flashes the blank map first.
 * - `/map?example` loads the worked example and does not save it
 *   (so it can never overwrite your map). `isExample` lets the UI say so.
 * - `importDoc` replaces the map and always saves it, leaving example mode.
 */
export function useMapDoc() {
  const [doc, dispatch] = useReducer(mapReducer, undefined, createBlankMap);
  const [ready, setReady] = useState(false);
  const [isExample, setIsExample] = useState(false);

  useEffect(() => {
    const example = new URLSearchParams(window.location.search).has('example');
    const initial = example ? createExampleMap() : loadMap();
    if (initial) dispatch({ type: 'replace', doc: initial });
    setIsExample(example);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready || isExample) return;
    const timer = window.setTimeout(() => saveMap(doc), SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [doc, ready, isExample]);

  const importDoc = useCallback(
    (next: MapDoc) => {
      dispatch({ type: 'replace', doc: next });
      if (isExample) {
        window.history.replaceState(null, '', '/map');
        setIsExample(false);
      }
    },
    [isExample],
  );

  return { doc, dispatch, ready, isExample, importDoc };
}
