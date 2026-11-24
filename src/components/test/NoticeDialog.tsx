'use client';

import { useState } from 'react';
import { Dialog, dialogStyles as ds } from '@/components/ui/Dialog';
import type { Moment } from '@/lib/test/types';

interface NoticeDialogProps {
  onSave: (kind: Moment['kind'], text: string) => void;
  onClose: () => void;
}

/** Logs a moment: the assumption showed up, or something contradicted it. */
export function NoticeDialog({ onSave, onClose }: NoticeDialogProps) {
  const [kind, setKind] = useState<Moment['kind']>('noticed');
  const [text, setText] = useState('');

  return (
    <Dialog
      title="What happened?"
      onSubmit={() => {
        if (!text.trim()) return;
        onSave(kind, text);
        onClose();
      }}
      onClose={onClose}
      footer={
        <>
          <span className={ds.grow} />
          <button type="button" className={ds.secondary} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={ds.primary} disabled={!text.trim()}>
            Save
          </button>
        </>
      }
    >
      <div className={ds.segmented} role="group" aria-label="Kind of moment">
        <button type="button" aria-pressed={kind === 'noticed'} onClick={() => setKind('noticed')}>
          It showed up
        </button>
        <button type="button" aria-pressed={kind === 'counter'} onClick={() => setKind('counter')}>
          Counterexample
        </button>
      </div>
      <div className={ds.field}>
        <textarea
          className={ds.textarea}
          aria-label="What happened"
          value={text}
          rows={3}
          placeholder={
            kind === 'noticed'
              ? 'What did you do or feel, and what was the thought?'
              : 'What happened that the assumption wouldn’t predict?'
          }
          onChange={(event) => setText(event.target.value)}
        />
      </div>
    </Dialog>
  );
}
