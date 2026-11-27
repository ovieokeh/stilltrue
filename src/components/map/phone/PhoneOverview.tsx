'use client';

import { useEffect, useState } from 'react';
import { ArrowLeftIcon } from '@/components/ui/icons';
import { COLUMNS } from '@/lib/map/columns';
import type { MapDoc } from '@/lib/map/types';
import { MapCanvas } from '../MapCanvas';
import styles from './PhoneOverview.module.css';

interface PhoneOverviewProps {
  doc: MapDoc;
  /** The card whose chain is lit at the start, if any. */
  initialPick: string | null;
  /** Leaves the overview for the card's lane. */
  onOpen: (cardId: string) => void;
  onClose: () => void;
}

/**
 * The whole map on a phone ("Your map"): the map canvas, full screen.
 * Tap a card to light its chain; "Open" goes to it in its lane.
 */
export function PhoneOverview({ doc, initialPick, onOpen, onClose }: PhoneOverviewProps) {
  const [picked, setPicked] = useState(initialPick);

  // Escape goes back to the lanes.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const pickedCard = picked ? doc.cards.find((card) => card.id === picked) : undefined;

  return (
    <div className={styles.overview} role="dialog" aria-modal="true" aria-labelledby="overview-title">
      <nav className={styles.top}>
        <button type="button" className={styles.iconButton} aria-label="Back to lanes" onClick={onClose}>
          <ArrowLeftIcon size={18} />
        </button>
        <h1 id="overview-title" className={styles.title}>
          Your map
        </h1>
      </nav>


      <MapCanvas
        doc={doc}
        picked={picked}
        onPick={setPicked}
        focusCard={initialPick}
        label="Map: drag to move, pinch or use the buttons to zoom"
      />

      <section className={styles.strip} aria-live="polite">
        {pickedCard ? (
          <>
            <p className={styles.pickedLane}>{COLUMNS[pickedCard.col].label}</p>
            <p className={styles.pickedText}>{pickedCard.text || COLUMNS[pickedCard.col].placeholder}</p>
            <button type="button" className={styles.primary} onClick={() => onOpen(pickedCard.id)}>
              Open
            </button>
          </>
        ) : (
          <p className={styles.hint}>Tap a card to light its chain.</p>
        )}
      </section>
    </div>
  );
}
