'use client';

import { useCallback, useLayoutEffect, useRef } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { ArrowLeftIcon, ArrowRightIcon, CloseIcon, FlaskIcon, PlusIcon } from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { LONG_CARD_CHARS } from '@/lib/map/geometry';
import type { MapCard } from '@/lib/map/types';
import { ReviewBadge } from '../ReviewBadge';
import styles from './PhoneCard.module.css';

/** A link sentence, e.g. "Because of 2 worries". `ask` marks one that asks for the first link. */
export interface PhoneLink {
  text: string;
  ask: boolean;
}

interface PhoneCardProps {
  card: MapCard;
  label: string;
  placeholder: string;
  /** How it connects to the lane before. Null shows nothing. */
  back: PhoneLink | null;
  /** How it connects to the lane after. Null shows nothing. */
  forward: PhoneLink | null;
  reviewCount: number;
  spotlit: boolean;
  /** This big assumption is being tested. */
  testing: boolean;
  /** Offers "Test this" (big assumptions only); null hides it. */
  onTest: ((id: string) => void) | null;
  onOpenReviews: (id: string) => void;
  registerTextarea: (id: string, element: HTMLTextAreaElement | null) => void;
  onText: (id: string, text: string) => void;
  /** Shows the card's chain. */
  onBack: (id: string) => void;
  /** Opens the sheet for choosing its links in the lane after. */
  onForward: (id: string) => void;
  onRemove: (id: string) => void;
}

/**
 * A card in the one-lane phone view. Grows to fit its text; tap the text to edit it.
 * Where it comes from sits above the text, where it leads sits below, each as a short sentence.
 */
export function PhoneCard({
  card,
  label,
  placeholder,
  back,
  forward,
  reviewCount,
  spotlit,
  testing,
  onTest,
  onOpenReviews,
  registerTextarea,
  onText,
  onBack,
  onForward,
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

  const long = card.text.trim().length > LONG_CARD_CHARS;
  const showTest = !!onTest && (testing || !!card.text.trim());

  return (
    <article className={cx(styles.card, !back && styles.noBack, spotlit && styles.spotlit)} data-card-id={card.id}>
      {reviewCount > 0 ? <ReviewBadge count={reviewCount} onOpen={() => onOpenReviews(card.id)} /> : null}
      {back ? (
        <button
          type="button"
          className={styles.link}
          aria-label={`${back.text}: show the chain`}
          onClick={() => onBack(card.id)}
        >
          <ArrowLeftIcon size={12} />
          <span>{back.text}</span>
        </button>
      ) : null}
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

      {long || showTest || forward ? (
        <div className={styles.footer}>
          {long ? (
            <span className={styles.longHint} title="Long cards often hold two ideas. Consider splitting this one.">
              Long
            </span>
          ) : null}
          {showTest ? (
            <button type="button" className={cx(styles.test, testing && styles.testing)} onClick={() => onTest?.(card.id)}>
              <FlaskIcon size={12} />
              {testing ? 'Testing' : 'Test this'}
            </button>
          ) : null}
          <span className={styles.spacer} />
          {forward ? (
            <button
              type="button"
              className={cx(styles.link, forward.ask && styles.ask)}
              aria-label={forward.ask ? undefined : `${forward.text}: show or change`}
              onClick={() => onForward(card.id)}
            >
              {forward.ask ? <PlusIcon size={12} /> : null}
              <span>{forward.text}</span>
              {forward.ask ? null : <ArrowRightIcon size={12} />}
            </button>
          ) : null}
        </div>
      ) : (
        <div className={styles.end} />
      )}
    </article>
  );
}
