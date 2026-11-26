'use client';

import { useState } from 'react';
import { Dialog, dialogStyles } from '@/components/ui/Dialog';
import { LANE_WORDS } from '@/lib/map/chain';
import { COLUMNS } from '@/lib/map/columns';
import type { MapCard } from '@/lib/map/types';
import styles from './ChainSheets.module.css';

interface NewCardSheetProps {
  col: number;
  /** Cards in the lane before, in order. */
  sources: MapCard[];
  /** Cards in the lane before to tick at the start. */
  ticked: readonly string[];
  /** `from` lists the ticked cards in the lane before. */
  onAdd: (text: string, from: string[]) => void;
  onClose: () => void;
}

/**
 * Adds a card by asking the lane's question, then which cards in the lane before it connects to.
 * "Skip for now" adds it without links.
 */
export function NewCardSheet({ col, sources, ticked, onAdd, onClose }: NewCardSheetProps) {
  const words = LANE_WORDS[col];
  const column = COLUMNS[col];
  const [text, setText] = useState('');
  const [from, setFrom] = useState<ReadonlySet<string>>(() => new Set(ticked));
  const ready = text.trim().length > 0;
  const showDrives = !!words.drives && sources.length > 0;

  const add = (links: string[]) => {
    if (!ready) return;
    onAdd(text.trim(), links);
    onClose();
  };

  return (
    <Dialog
      top={<p className={styles.kicker}>{column.newLabel}</p>}
      title={words.ask}
      onSubmit={() => add(sources.filter((card) => from.has(card.id)).map((card) => card.id))}
      onClose={onClose}
      footer={
        <div className={styles.actions}>
          {showDrives ? (
            <button type="button" className={dialogStyles.secondary} disabled={!ready} onClick={() => add([])}>
              Skip for now
            </button>
          ) : null}
          <button type="submit" className={dialogStyles.primary} disabled={!ready}>
            {words.addButton}
          </button>
        </div>
      }
    >
      <textarea
        className={styles.field}
        rows={2}
        value={text}
        placeholder={column.placeholder}
        aria-label={words.ask}
        onChange={(event) => setText(event.target.value)}
      />
      {showDrives ? (
        <fieldset className={styles.drives}>
          <legend>{words.drives}</legend>
          {sources.map((card) => (
            <label key={card.id} className={styles.row}>
              <input
                type="checkbox"
                checked={from.has(card.id)}
                onChange={(event) =>
                  setFrom((current) => {
                    const next = new Set(current);
                    if (event.target.checked) next.add(card.id);
                    else next.delete(card.id);
                    return next;
                  })
                }
              />
              <span>{card.text || COLUMNS[col - 1].placeholder}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
    </Dialog>
  );
}
