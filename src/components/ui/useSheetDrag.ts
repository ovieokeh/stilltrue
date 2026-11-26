'use client';

import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';

/**
 * How much of a phone sheet shows:
 *   full → all of it
 *   half → the top part
 *   peek → only the header, so the map behind stays visible
 */
export type Detent = 'full' | 'half' | 'peek';

/** Matches the panels' phone breakpoint. Above it, sheets are side panels or centred dialogs and don't drag. */
const PHONE_QUERY = '(max-width: 640px)';
/** Height left showing at peek: the handle and header. */
const PEEK_VISIBLE = 64;
/** Share of the sheet hidden below the screen at half. */
const HALF_HIDDEN = 0.4;
/** Travel before a press counts as a drag, so taps still work. */
const DRAG_START = 6;
/** Dragging this far below the lowest detent closes the sheet. */
const DISMISS_DISTANCE = 80;
/** Release speed (px/ms) that counts as a flick. */
const FLICK_SPEED = 0.5;
const CLOSE_MS = 220;

interface Options {
  /** Allowed heights, tallest first. */
  detents: readonly Detent[];
  initial: Detent;
  /** Called after the sheet has slid away. */
  onDismiss: () => void;
}

interface DragState {
  pointerId: number;
  startY: number;
  base: number;
  y: number;
  lastY: number;
  lastT: number;
  velocity: number;
  moved: boolean;
}

/**
 * Drag-to-move for bottom sheets on phones.
 * Drag the handle or header to change height; drag down past the lowest height (or flick) to close.
 * Tapping the header of a peeking sheet brings it back up.
 * Off phones it does nothing, so the same component can be a side panel or a centred dialog there.
 */
export function useSheetDrag<T extends HTMLElement>({ detents, initial, onDismiss }: Options) {
  const sheetRef = useRef<T>(null);
  const [enabled, setEnabled] = useState(false);
  const [height, setHeight] = useState(0);
  const [detent, setDetentState] = useState<Detent>(initial);
  const [dragY, setDragY] = useState<number | null>(null);
  const [closing, setClosing] = useState(false);
  const drag = useRef<DragState | null>(null);

  useLayoutEffect(() => {
    const query = window.matchMedia(PHONE_QUERY);
    const update = () => setEnabled(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useLayoutEffect(() => {
    const element = sheetRef.current;
    if (!enabled || !element) return;
    // offsetHeight ignores transforms, so moving the sheet doesn't change it.
    setHeight(element.offsetHeight);
    const observer = new ResizeObserver(() => setHeight(element.offsetHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, [enabled]);

  const offsetOf = useCallback(
    (d: Detent) => (d === 'full' ? 0 : d === 'half' ? Math.round(height * HALF_HIDDEN) : Math.max(0, height - PEEK_VISIBLE)),
    [height],
  );

  const dismiss = useCallback(() => {
    if (!enabled) {
      onDismiss();
      return;
    }
    setClosing(true);
    window.setTimeout(onDismiss, CLOSE_MS);
  }, [enabled, onDismiss]);

  const setDetent = useCallback(
    (d: Detent) => {
      if (enabled && detents.includes(d)) setDetentState(d);
    },
    [detents, enabled],
  );

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (!enabled || event.button !== 0) return;
    // Buttons, tabs and fields inside the header keep working as normal.
    if ((event.target as Element).closest('button, a, input, textarea, select, label, [role="tab"]')) return;
    const base = offsetOf(detent);
    drag.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      base,
      y: base,
      lastY: event.clientY,
      lastT: event.timeStamp,
      velocity: 0,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.pointerId) return;
    const dy = event.clientY - d.startY;
    if (!d.moved && Math.abs(dy) < DRAG_START) return;
    d.moved = true;
    const dt = Math.max(1, event.timeStamp - d.lastT);
    d.velocity = (event.clientY - d.lastY) / dt;
    d.lastY = event.clientY;
    d.lastT = event.timeStamp;
    const raw = d.base + dy;
    // Resist dragging above full height.
    d.y = raw < 0 ? raw / 4 : raw;
    setDragY(d.y);
  };

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.pointerId) return;
    // Count the release point too, in case no move event arrived after the last position.
    onPointerMove(event);
    drag.current = null;
    setDragY(null);
    if (!d.moved) {
      // A tap on a peeking sheet's header brings it back.
      if (detent === 'peek') setDetentState(initial === 'peek' ? detents[0] : initial);
      return;
    }
    const lowest = offsetOf(detents[detents.length - 1]);
    // Dragged well past the lowest height: close.
    if (d.y > lowest + DISMISS_DISTANCE) {
      dismiss();
      return;
    }
    // A flick moves one step from where the drag started; flicking down from the lowest step closes.
    if (Math.abs(d.velocity) > FLICK_SPEED) {
      const from = detents.indexOf(detent);
      const to = from + (d.velocity > 0 ? 1 : -1);
      if (to >= detents.length) dismiss();
      else setDetentState(detents[Math.max(0, to)]);
      return;
    }
    // A slow drag settles on the nearest step.
    let best = detents[0];
    for (const candidate of detents) {
      if (Math.abs(offsetOf(candidate) - d.y) < Math.abs(offsetOf(best) - d.y)) best = candidate;
    }
    setDetentState(best);
  };

  const onPointerCancel = () => {
    drag.current = null;
    setDragY(null);
  };

  const y = closing ? height + 40 : (dragY ?? offsetOf(detent));
  const style: CSSProperties | undefined = enabled
    ? {
        transform: `translateY(${y}px)`,
        transition: dragY === null ? `transform ${closing ? CLOSE_MS : 280}ms var(--ease-out)` : 'none',
      }
    : undefined;

  return {
    enabled,
    detent,
    setDetent,
    dismiss,
    sheetRef,
    style,
    /** Spread on the handle and header: the parts you can grab. */
    grabProps: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, 'data-sheet-grab': '' },
  };
}
