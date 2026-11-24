'use client';

import { useEffect } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { RedoIcon, UndoIcon } from '@/components/ui/icons';

const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

const isEditable = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.tagName === 'TEXTAREA' || target.tagName === 'INPUT' || target.tagName === 'SELECT');

/**
 * ⌘Z / ⇧⌘Z (Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y elsewhere) for map history.
 * Inside a text field the browser's own text undo wins.
 */
export function useUndoShortcuts(undo: () => void, redo: () => void) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = isMac() ? event.metaKey : event.ctrlKey;
      if (!mod || isEditable(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (key === 'y' && !isMac()) {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [redo, undo]);
}

interface UndoRedoProps {
  undoLabel: string | null;
  redoLabel: string | null;
  onUndo: () => void;
  onRedo: () => void;
}

/** Header buttons. Disabled when there is nothing to undo or redo. */
export function UndoRedo({ undoLabel, redoLabel, onUndo, onRedo }: UndoRedoProps) {
  const mod = isMac() ? '⌘' : 'Ctrl+';
  return (
    <>
      <IconButton
        label={undoLabel ? `Undo ${undoLabel} (${mod}Z)` : 'Nothing to undo'}
        disabled={!undoLabel}
        onClick={onUndo}
      >
        <UndoIcon size={18} />
      </IconButton>
      <IconButton
        label={redoLabel ? `Redo ${redoLabel} (${isMac() ? '⇧⌘Z' : 'Ctrl+Shift+Z'})` : 'Nothing to redo'}
        disabled={!redoLabel}
        onClick={onRedo}
      >
        <RedoIcon size={18} />
      </IconButton>
    </>
  );
}
