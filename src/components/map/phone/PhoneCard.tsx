'use client';

import { useCallback, useLayoutEffect, useRef } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { CloseIcon, FlaskIcon, PlusIcon } from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { LONG_CARD_CHARS } from '@/lib/map/geometry';
import type { MapCard } from '@/lib/map/types';
import { ReviewBadge } from '../ReviewBadge';
import styles from './PhoneCard.module.css';

export type PhoneCardTone = 'default' | 'lit' | 'dim';

interface PhoneCardProps {
  card: MapCard;
  label: string;
  placeholder: string;
  /** Links from the previous lane. */
  inCount: number;
  /** Links to the next lane. */
  outCount: number;
  prevLabel?: string;
  nextLabel?: string;
  tone: PhoneCardTone;
  reviewCount: number;
  spotlit: boolean;
  /** This big assumption is being tested. */
  testing: boolean;
  /** Offers "Test this" (big assumptions only); null hides it. */
  onTest: ((id: string) => void) | null;
  onOpenReviews: (id: string) => void;
  registerTextarea: (id: string, element: HTMLTextAreaElement | null) => void;
  onText: (id: string, text: string) => void;
  onTraceBack: (id: string) => void;
  onTraceForward: (id: string) => void;
  onConnect: (id: string) => void;
  onRemove: (id: string) => void;
}

/**
 * A card in the one-lane phone view. Grows to fit its text.
 * The chips count links to neighboring lanes; tapping one traces this card's chain there.
 */
export function PhoneCard({
  card,
  label,
  placeholder,
  inCount,
  outCount,
  prevLabel,
  nextLabel,
  tone,
  reviewCount,
  spotlit,
  testing,
  onTest,
  onOpenReviews,
  registerTextarea,
  onText,
  onTraceBack,
  onTraceForward,
  onConnect,
  onRemove,
}: PhoneCardProps) {
  const textarea = useRef<HTMLTextAreaElement | null>(null);

  const setRef = useCallback(
    (element: HTMLTextAreaElement | null) => {
      textarea.current = element;
      registerTextarea(card.id, element);
    },
    [card.id, registerTextarea],
  );

  // Auto-grow: reset, then size to content.
  useLayoutEffect(() => {
    const element = textarea.current;
    if (!element) return;
    element.style.height = '0px';
    element.style.height = `${element.scrollHeight}px`;
  }, [card.text]);

  const lit = tone === 'lit';

  return (
    <article
      className={cx(styles.card, lit && styles.lit, tone === 'dim' && styles.dim, spotlit && styles.spotlit)}
      data-card-id={card.id}
    >
      {reviewCount > 0 ? <ReviewBadge count={reviewCount} onOpen={() => onOpenReviews(card.id)} /> : null}
      <textarea
        ref={setRef}
        rows={1}
        className={styles.text}
        value={card.text}
        placeholder={placeholder}
        aria-label={label}
        onChange={(event) => onText(card.id, event.target.value)}
      />
      <IconButton label="Remove card" variant="chip" size="sm" className={styles.remove} onClick={() => onRemove(card.id)}>
        <CloseIcon size={11} />
      </IconButton>

      <div className={styles.footer}>
        {inCount > 0 && prevLabel ? (
          <button
            type="button"
            className={cx(styles.chip, lit && styles.hot)}
            aria-label={`Trace back to ${inCount} linked in ${prevLabel}`}
            onClick={() => onTraceBack(card.id)}
          >
            <span>← {inCount}</span>
          </button>
        ) : null}
        {card.text.trim().length > LONG_CARD_CHARS ? (
          <span className={styles.longHint} title="Long cards often hold two ideas. Consider splitting this one.">
            Long
          </span>
        ) : null}
        {onTest && (testing || card.text.trim()) ? (
          <button
            type="button"
            className={cx(styles.test, testing && styles.testing)}
            onClick={() => onTest(card.id)}
          >
            <FlaskIcon size={12} />
            {testing ? 'Testing' : 'Test this'}
          </button>
        ) : null}
        <span className={styles.spacer} />
        {outCount > 0 && nextLabel ? (
          <button
            type="button"
            className={cx(styles.chip, lit && styles.hot)}
            aria-label={`Trace forward to ${outCount} linked in ${nextLabel}`}
            onClick={() => onTraceForward(card.id)}
          >
            <span>{outCount} →</span>
          </button>
        ) : null}
        {nextLabel ? (
          <button
            type="button"
            className={styles.connect}
            aria-label={`Connect to ${nextLabel}`}
            onClick={() => onConnect(card.id)}
          >
            <span>
              <PlusIcon size={12} />
            </span>
          </button>
        ) : null}
      </div>
    </article>
  );
}
