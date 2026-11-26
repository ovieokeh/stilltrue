'use client';

import { Dialog, dialogStyles } from '@/components/ui/Dialog';
import { LanesIcon, PlusIcon } from '@/components/ui/icons';
import { LANE_WORDS } from '@/lib/map/chain';
import { COLUMNS } from '@/lib/map/columns';
import type { MapCard } from '@/lib/map/types';
import styles from './ChainSheets.module.css';

interface LinkSheetProps {
  source: MapCard;
  /** Cards in the lane after, in order. */
  targets: MapCard[];
  linked: ReadonlySet<string>;
  onToggle: (targetId: string, linked: boolean) => void;
  /** Adds a new card to the lane after, linked to the source. */
  onNew: () => void;
  /** Shows the source's chain on the whole map. */
  onSeeChain: () => void;
  onClose: () => void;
}

/**
 * Chooses a card's links in the lane after by asking that lane's question,
 * e.g. "Why do you do this?" with the worries behind it ticked.
 */
export function LinkSheet({ source, targets, linked, onToggle, onNew, onSeeChain, onClose }: LinkSheetProps) {
  const words = LANE_WORDS[source.col];
  const target = COLUMNS[source.col + 1];

  return (
    <Dialog
      top={<p className={styles.source}>{source.text || COLUMNS[source.col].placeholder}</p>}
      title={words.linkAsk ?? `Connect to ${target.label}`}
      subtitle={words.linkHint}
      onSubmit={onClose}
      onClose={onClose}
      footer={
        <div className={styles.actions}>
          <button type="button" className={dialogStyles.secondary} onClick={onSeeChain}>
            <LanesIcon />
            See the chain
          </button>
          <button type="submit" className={dialogStyles.primary}>
            Done
          </button>
        </div>
      }
    >
      <div>
        <ul className={styles.list}>
          {targets.map((card) => (
            <li key={card.id}>
              <label className={styles.row}>
                <input
                  type="checkbox"
                  checked={linked.has(card.id)}
                  onChange={(event) => onToggle(card.id, event.target.checked)}
                />
                <span>{card.text || target.placeholder}</span>
              </label>
            </li>
          ))}
        </ul>
        <button type="button" className={styles.new} onClick={onNew}>
          <span aria-hidden="true">
            <PlusIcon size={10} />
          </span>
          {words.linkNew ?? target.newLabel}
        </button>
      </div>
    </Dialog>
  );
}
