'use client';

import { useCallback, useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { CloseIcon, FlaskIcon } from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { LONG_CARD_CHARS, type Box } from '@/lib/map/geometry';
import type { MapCard } from '@/lib/map/types';
import { Port } from './Port';
import { ReviewBadge } from './ReviewBadge';
import styles from './Card.module.css';

export interface CardState {
  dragging: boolean;
  /** A wire is being drawn from this card. */
  source: boolean;
  /** A wire would snap to this card. */
  target: boolean;
  /** Part of the hovered card's chain. */
  lit: boolean;
  /** Outside the hovered card's chain. */
  dimmed: boolean;
  hasIn: boolean;
  hasOut: boolean;
}

interface CardProps {
  card: MapCard;
  box: Box;
  width: number;
  /** In a lane outside the visible window: faded out and not focusable. */
  hidden: boolean;
  label: string;
  placeholder: string;
  canConnect: boolean;
  state: CardState;
  /** Open Refine suggestions for this card. */
  reviewCount: number;
  /** Briefly ringed, e.g. after "Show card" in the Refine panel. */
  spotlit: boolean;
  /** Part of the suggestion being previewed. */
  previewed: boolean;
  /** Suggested replacement text, shown over the card while previewing. */
  previewText: string | null;
  /** Text is taller than the card's capped height (faded at the bottom). */
  clamped: boolean;
  /** Skip the move animation (first layout). */
  instant: boolean;
  /** Changes when text could reflow for another reason (e.g. fonts finished loading). */
  measureKey: number;
  /** Reports the height the card's text needs, including padding and border. */
  onMeasure: (id: string, height: number) => void;
  onEditing: (id: string, editing: boolean) => void;
  /** This big assumption is being tested. */
  testing: boolean;
  /** Offers "Test this" (big assumptions only); null hides it. */
  onTest: ((id: string) => void) | null;
  onOpenReviews: (id: string) => void;
  registerTextarea: (id: string, element: HTMLTextAreaElement | null) => void;
  onPointerDown: (id: string, event: PointerEvent) => void;
  onMouseDown: (event: MouseEvent) => void;
  onPortPointerDown: (id: string, event: PointerEvent) => void;
  onAddLinked: (id: string) => void;
  onHover: (id: string, hovering: boolean) => void;
  onTextChange: (id: string, text: string) => void;
  onRemove: (id: string) => void;
  /** Move up (-1) or down (+1) within the lane. */
  onNudge: (id: string, delta: -1 | 1) => void;
}

export function Card({
  card,
  box,
  width,
  hidden,
  label,
  placeholder,
  canConnect,
  state,
  reviewCount,
  spotlit,
  previewed,
  previewText,
  clamped,
  instant,
  measureKey,
  onMeasure,
  onEditing,
  testing,
  onTest,
  onOpenReviews,
  registerTextarea,
  onPointerDown,
  onMouseDown,
  onPortPointerDown,
  onAddLinked,
  onHover,
  onTextChange,
  onRemove,
  onNudge,
}: CardProps) {
  const textarea = useRef<HTMLTextAreaElement | null>(null);

  const setTextarea = useCallback(
    (element: HTMLTextAreaElement | null) => {
      textarea.current = element;
      registerTextarea(card.id, element);
    },
    [card.id, registerTextarea],
  );

  const preview = useRef<HTMLDivElement | null>(null);

  // Measure the text's natural height whenever it could change.
  // While a rewrite is previewed, the card also grows to show the proposed text.
  useLayoutEffect(() => {
    const element = textarea.current;
    if (!element) return;
    const previous = element.style.height;
    element.style.height = '0px';
    let needed = element.scrollHeight + 2; // + top and bottom border
    element.style.height = previous;
    if (preview.current) needed = Math.max(needed, preview.current.scrollHeight + 2);
    onMeasure(card.id, needed);
  }, [card.id, card.text, previewText, width, measureKey, onMeasure]);

  const isLong = card.text.trim().length > LONG_CARD_CHARS;

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!event.altKey) return;
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      onNudge(card.id, event.key === 'ArrowUp' ? -1 : 1);
    }
  };

  return (
    <div
      className={styles.slot}
      data-dragging={state.dragging || undefined}
      data-raised={state.source || undefined}
      data-hidden={hidden || undefined}
      data-instant={instant || undefined}
      data-card-id={card.id}
      inert={hidden}
      style={{
        width,
        height: box.h,
        transform: `translate(${box.x}px, ${box.y}px)`,
      }}
      onPointerEnter={() => onHover(card.id, true)}
      onPointerLeave={() => onHover(card.id, false)}
    >
      <div
        className={cx(
          styles.card,
          state.hasOut && styles.hasOut,
          state.dragging && styles.dragging,
          state.source && styles.source,
          state.target && styles.target,
          state.lit && styles.lit,
          state.dimmed && styles.dimmed,
          spotlit && styles.spotlit,
          previewed && styles.previewed,
          clamped && styles.clamped,
          testing && styles.testing,
        )}
        onPointerDown={(event) => onPointerDown(card.id, event)}
        onMouseDown={onMouseDown}
      >
        <textarea
          ref={setTextarea}
          className={styles.text}
          value={card.text}
          placeholder={placeholder}
          aria-label={label}
          aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
          onChange={(event) => onTextChange(card.id, event.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => onEditing(card.id, true)}
          onBlur={() => onEditing(card.id, false)}
        />

        {isLong ? (
          <span className={styles.longHint} title="Long cards often hold two ideas. Consider splitting this one.">
            Long
          </span>
        ) : null}

        {previewText ? (
          <div ref={preview} className={styles.previewText} aria-hidden="true">
            {previewText}
          </div>
        ) : null}

        {state.hasIn ? <span className={styles.inDot} aria-hidden="true" /> : null}

        {reviewCount > 0 ? <ReviewBadge count={reviewCount} onOpen={() => onOpenReviews(card.id)} /> : null}

        {testing ? (
          <button type="button" className={styles.testingTag} onClick={() => onTest?.(card.id)}>
            <FlaskIcon size={11} />
            Testing
          </button>
        ) : onTest && card.text.trim() ? (
          <button type="button" className={styles.testThis} onClick={() => onTest(card.id)}>
            <FlaskIcon size={11} />
            Test this
          </button>
        ) : null}

        {canConnect ? (
          <Port
            className={styles.port}
            filled={state.hasOut}
            active={state.source}
            onPointerDown={(event) => onPortPointerDown(card.id, event)}
            onKeyboardActivate={() => onAddLinked(card.id)}
          />
        ) : null}

        <IconButton
          label="Remove card"
          variant="chip"
          size="sm"
          className={styles.remove}
          onClick={() => onRemove(card.id)}
        >
          <CloseIcon size={12} />
        </IconButton>
      </div>
    </div>
  );
}
