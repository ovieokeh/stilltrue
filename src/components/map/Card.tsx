'use client';

import type { KeyboardEvent, MouseEvent, PointerEvent } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { CloseIcon } from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { BOARD, type Box } from '@/lib/map/geometry';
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
      inert={hidden}
      style={{
        width,
        height: BOARD.cardHeight,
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
        )}
        onPointerDown={(event) => onPointerDown(card.id, event)}
        onMouseDown={onMouseDown}
      >
        <textarea
          ref={(element) => registerTextarea(card.id, element)}
          className={styles.text}
          value={card.text}
          placeholder={placeholder}
          aria-label={label}
          aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
          onChange={(event) => onTextChange(card.id, event.target.value)}
          onKeyDown={handleKeyDown}
        />

        {previewText ? (
          <div className={styles.previewText} aria-hidden="true">
            {previewText}
          </div>
        ) : null}

        {state.hasIn ? <span className={styles.inDot} aria-hidden="true" /> : null}

        {reviewCount > 0 ? <ReviewBadge count={reviewCount} onOpen={() => onOpenReviews(card.id)} /> : null}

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
