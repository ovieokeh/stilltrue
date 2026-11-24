'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { createId } from '@/lib/id';
import {
  cardAt,
  columnIds,
  computeLayout,
  dropIndex,
  heightOf,
  isLaneVisible,
  outPort,
  type BoardMetrics,
  type Heights,
  type DragState,
} from '@/lib/map/geometry';
import type { MapAction } from '@/lib/map/reducer';
import type { MapDoc, Point } from '@/lib/map/types';

/** A connector being drawn from a card's port. */
export interface WireState {
  from: string;
  fromCol: number;
  point: Point;
  /** The card the wire would snap to on release. */
  over: string | null;
  /** False until the pointer has moved past the drag threshold. */
  live: boolean;
}

interface Pending {
  kind: 'card' | 'wire';
  id: string;
  col: number;
  startX: number;
  startY: number;
  originY: number;
  active: boolean;
}

interface Options {
  doc: MapDoc;
  dispatch: Dispatch<MapAction>;
  metrics: BoardMetrics;
  heights: Heights;
  boardRef: RefObject<HTMLDivElement | null>;
  focusCard: (id: string) => void;
  addCard: (col: number, linkFrom?: string) => void;
}

/** Pointer travel (px) before a press becomes a drag. Below it, a press is a click. */
const DRAG_THRESHOLD = 4;

const isFocusedTextarea = (target: EventTarget | null) =>
  target instanceof HTMLTextAreaElement && target === document.activeElement;

const isInsideButton = (target: EventTarget | null) =>
  target instanceof Element && target.closest('button') !== null;

/**
 * All transient board state: dragging, wiring, hover, selection, open info.
 *
 * Flow:
 * 1. A press on a card or port records a pending gesture.
 * 2. Window pointermove turns it into a drag once it passes the threshold.
 * 3. Window pointerup commits it: reorder, link, or (if it never moved) click.
 */
export function useBoardInteractions({ doc, dispatch, metrics, heights, boardRef, focusCard, addCard }: Options) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const [wire, setWire] = useState<WireState | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [selectedLink, setSelectedLink] = useState<string | null>(null);
  const [openInfo, setOpenInfo] = useState<number | null>(null);

  const pending = useRef<Pending | null>(null);
  const docRef = useRef(doc);
  const metricsRef = useRef(metrics);
  const heightsRef = useRef(heights);
  const dragRef = useRef<DragState | null>(null);
  const wireRef = useRef<WireState | null>(null);

  useLayoutEffect(() => {
    docRef.current = doc;
    metricsRef.current = metrics;
    heightsRef.current = heights;
  }, [doc, metrics, heights]);

  const updateDrag = useCallback((next: DragState | null) => {
    dragRef.current = next;
    setDrag(next);
  }, []);

  const updateWire = useCallback((next: WireState | null) => {
    wireRef.current = next;
    setWire(next);
  }, []);

  useEffect(() => {
    const root = document.documentElement;

    const toBoard = (event: PointerEvent): Point => {
      const rect = boardRef.current?.getBoundingClientRect();
      return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
    };

    const finish = () => {
      pending.current = null;
      root.classList.remove('is-dragging');
    };

    const onMove = (event: PointerEvent) => {
      const gesture = pending.current;
      if (!gesture) return;

      const dx = event.clientX - gesture.startX;
      const dy = event.clientY - gesture.startY;
      if (!gesture.active) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        gesture.active = true;
        root.classList.add('is-dragging');
        (document.activeElement as HTMLElement | null)?.blur?.();
        setHover(null);
      }

      const cards = docRef.current.cards;
      if (gesture.kind === 'card') {
        const heights = heightsRef.current;
        const middle = gesture.originY + dy + heightOf(heights, gesture.id) / 2;
        updateDrag({
          id: gesture.id,
          col: gesture.col,
          originY: gesture.originY,
          dx,
          dy,
          target: dropIndex(cards, gesture.col, gesture.id, middle, heights),
        });
        return;
      }

      const point = toBoard(event);
      const m = metricsRef.current;
      const targetCol = gesture.col + 1;
      const over = isLaneVisible(m, targetCol)
        ? cardAt(point, columnIds(cards, targetCol), computeLayout(cards, null, m, heightsRef.current), m.cardWidth)
        : null;
      updateWire({ from: gesture.id, fromCol: gesture.col, point, over, live: true });
    };

    const onUp = () => {
      const gesture = pending.current;
      finish();
      if (!gesture) return;

      if (gesture.kind === 'card') {
        if (!gesture.active) {
          focusCard(gesture.id);
          return;
        }
        const dropped = dragRef.current;
        updateDrag(null);
        if (!dropped) return;
        const ids = columnIds(docRef.current.cards, dropped.col).filter((id) => id !== dropped.id);
        ids.splice(dropped.target, 0, dropped.id);
        dispatch({ type: 'reorder', col: dropped.col, ids });
        return;
      }

      const released = wireRef.current;
      updateWire(null);
      if (!gesture.active) {
        // A click on a port adds a linked card in the next lane.
        addCard(gesture.col + 1, gesture.id);
        return;
      }
      if (released?.over) {
        dispatch({ type: 'addLink', id: createId(), from: released.from, to: released.over });
      }
    };

    const onCancel = () => {
      finish();
      updateDrag(null);
      updateWire(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      root.classList.remove('is-dragging');
    };
  }, [addCard, boardRef, dispatch, focusCard, updateDrag, updateWire]);

  const clearSelection = useCallback(() => {
    setSelectedLink(null);
    setOpenInfo(null);
  }, []);

  const onCardPointerDown = useCallback(
    (id: string, event: ReactPointerEvent) => {
      if (event.button !== 0) return;
      if (isFocusedTextarea(event.target) || isInsideButton(event.target)) return;
      const box = computeLayout(docRef.current.cards, null, metricsRef.current, heightsRef.current)[id];
      if (!box) return;
      pending.current = {
        kind: 'card',
        id,
        col: box.col,
        startX: event.clientX,
        startY: event.clientY,
        originY: box.y,
        active: false,
      };
      clearSelection();
    },
    [clearSelection],
  );

  /** Stop the browser from focusing the textarea on press. Focus happens on release, if it was a click. */
  const onCardMouseDown = useCallback((event: ReactMouseEvent) => {
    if (isFocusedTextarea(event.target) || isInsideButton(event.target)) return;
    event.preventDefault();
  }, []);

  const onPortPointerDown = useCallback(
    (id: string, event: ReactPointerEvent) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      event.preventDefault();
      const m = metricsRef.current;
      const box = computeLayout(docRef.current.cards, null, m, heightsRef.current)[id];
      if (!box) return;
      pending.current = {
        kind: 'wire',
        id,
        col: box.col,
        startX: event.clientX,
        startY: event.clientY,
        originY: box.y,
        active: false,
      };
      updateWire({ from: id, fromCol: box.col, point: outPort(box, m), over: null, live: false });
      clearSelection();
      setHover(null);
    },
    [clearSelection, updateWire],
  );

  const onCardHover = useCallback((id: string, hovering: boolean) => {
    if (pending.current?.active) return;
    setHover((current) => (hovering ? id : current === id ? null : current));
  }, []);

  const toggleLink = useCallback((id: string) => {
    setOpenInfo(null);
    setSelectedLink((current) => (current === id ? null : id));
  }, []);

  const toggleInfo = useCallback((col: number) => {
    setSelectedLink(null);
    setOpenInfo((current) => (current === col ? null : col));
  }, []);

  const closeInfo = useCallback(() => setOpenInfo(null), []);

  return {
    drag,
    wire,
    hover,
    selectedLink,
    openInfo,
    clearSelection,
    onCardPointerDown,
    onCardMouseDown,
    onPortPointerDown,
    onCardHover,
    toggleLink,
    toggleInfo,
    closeInfo,
  };
}
