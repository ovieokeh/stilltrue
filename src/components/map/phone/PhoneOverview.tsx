'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { ArrowLeftIcon, FitIcon, MinusIcon, PlusIcon } from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { COLUMNS, LAST_COLUMN } from '@/lib/map/columns';
import { columnIds, lineage } from '@/lib/map/geometry';
import type { MapDoc } from '@/lib/map/types';
import styles from './PhoneOverview.module.css';

// The world: cards at reading size, laid out like the desktop board.
const PAD = 24;
const CARD_W = 200;
const CARD_H = 112;
const COL_GAP = 64;
const ROW_GAP = 14;
const HEAD = 48;
const WORLD_W = PAD * 2 + COLUMNS.length * CARD_W + LAST_COLUMN * COL_GAP;
const MAX_SCALE = 1.25;
const STEP = 1.4;
/** How far past its edge the map can be dragged. */
const EDGE = 48;
/** Movement (px) before a press becomes a drag, so taps still pick cards. */
const DRAG_START = 6;

const colX = (col: number) => PAD + col * (CARD_W + COL_GAP);

interface View {
  s: number;
  x: number;
  y: number;
}

interface PhoneOverviewProps {
  doc: MapDoc;
  /** The card whose chain is lit at the start, if any. */
  initialPick: string | null;
  /** Leaves the overview for the card's lane. */
  onOpen: (cardId: string) => void;
  onClose: () => void;
}

/**
 * The whole map on a phone: a bounded canvas to drag and zoom (pinch or buttons).
 * Tap a card to light its chain; "Open" goes to it in its lane.
 */
export function PhoneOverview({ doc, initialPick, onOpen, onClose }: PhoneOverviewProps) {
  const viewport = useRef<HTMLElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [picked, setPicked] = useState(initialPick);
  const [view, setView] = useState<View | null>(null);
  const [easing, setEasing] = useState(false);
  const [panning, setPanning] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ view: View; x: number; y: number; dist: number } | null>(null);
  const moved = useRef(false);

  const pos = useMemo(() => {
    const result = new Map<string, { x: number; y: number }>();
    COLUMNS.forEach((_, col) =>
      columnIds(doc.cards, col).forEach((id, row) =>
        result.set(id, { x: colX(col), y: PAD + HEAD + row * (CARD_H + ROW_GAP) }),
      ),
    );
    return result;
  }, [doc.cards]);
  const rows = Math.max(1, ...COLUMNS.map((_, col) => columnIds(doc.cards, col).length));
  const worldH = PAD + HEAD + rows * (CARD_H + ROW_GAP) - ROW_GAP + PAD;
  const minScale = size.w ? Math.min(1, (size.w - 32) / WORLD_W) : 1;

  /** Keeps the map from being dragged out of view; centres it when it's smaller than the screen. */
  const clamp = (x: number, y: number, s: number): View => {
    const w = WORLD_W * s;
    const h = worldH * s;
    const cx = w + 2 * EDGE <= size.w ? (size.w - w) / 2 : Math.min(EDGE, Math.max(size.w - w - EDGE, x));
    const cy = h + 2 * EDGE <= size.h ? Math.min(EDGE, Math.max(16, y)) : Math.min(EDGE, Math.max(size.h - h - EDGE, y));
    return { s, x: cx, y: cy };
  };

  const fitView = () => clamp(16, 16, minScale);
  /** Reading size, with a card's lane at the left edge. */
  const cardView = (id: string): View | null => {
    const p = pos.get(id);
    return p ? clamp(16 - p.x, 16 - p.y + PAD, 1) : null;
  };

  useLayoutEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({ w: Math.round(entry.contentRect.width), h: Math.round(entry.contentRect.height) }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // The first view, once the screen is measured: the picked card's lane, or the whole map.
  useEffect(() => {
    if (!size.w || view) return;
    setView((initialPick && cardView(initialPick)) || fitView());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.w]);

  // Escape goes back to the lanes.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const zoomTo = (next: number) => {
    if (!view) return;
    const s = Math.max(minScale, Math.min(MAX_SCALE, next));
    const mx = size.w / 2;
    const my = size.h / 2;
    const k = s / view.s;
    setEasing(true);
    setView(clamp(mx - (mx - view.x) * k, my - (my - view.y) * k, s));
  };

  const startGesture = () => {
    if (!view) return;
    const points = [...pointers.current.values()];
    const [a, b] = points;
    gesture.current = b
      ? { view, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dist: Math.hypot(a.x - b.x, a.y - b.y) }
      : { view, x: a.x, y: a.y, dist: 0 };
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 1) moved.current = false;
    if (pointers.current.size <= 2) startGesture();
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const g = gesture.current;
    if (!g) return;
    const [a, b] = [...pointers.current.values()];
    const mx = b ? (a.x + b.x) / 2 : a.x;
    const my = b ? (a.y + b.y) / 2 : a.y;
    if (!moved.current && !b && Math.hypot(mx - g.x, my - g.y) < DRAG_START) return;
    if (!moved.current) {
      moved.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setPanning(true);
      setEasing(false);
    }
    // Pinch scales around the point between the fingers; the fingers' travel pans.
    const rect = event.currentTarget.getBoundingClientRect();
    const s = b && g.dist ? Math.max(minScale, Math.min(MAX_SCALE, g.view.s * (Math.hypot(a.x - b.x, a.y - b.y) / g.dist))) : g.view.s;
    const ox = g.x - rect.left;
    const oy = g.y - rect.top;
    const k = s / g.view.s;
    setView(clamp(ox - (ox - g.view.x) * k + (mx - g.x), oy - (oy - g.view.y) * k + (my - g.y), s));
  };

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size > 0) {
      startGesture();
      return;
    }
    gesture.current = null;
    setPanning(false);
  };

  const lit = useMemo(() => (picked ? lineage(doc.links, picked) : null), [doc.links, picked]);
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

      <main
        ref={viewport}
        className={cx(styles.viewport, panning && styles.panning)}
        aria-label="Map: drag to move, pinch or use the buttons to zoom"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {view ? (
          <div
            className={cx(styles.world, easing && styles.easing)}
            style={{ width: WORLD_W, height: worldH, transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}
            onTransitionEnd={() => setEasing(false)}
          >
            {COLUMNS.map((column, col) => (
              <div key={column.key}>
                <div
                  className={styles.lane}
                  style={{ left: colX(col) - 10, top: PAD - 6, width: CARD_W + 20, height: worldH - PAD * 2 + 12 }}
                />
                <div className={styles.laneHead} style={{ left: colX(col), top: PAD, width: CARD_W }}>
                  {col === LAST_COLUMN ? <b className={styles.dot} aria-hidden="true" /> : null}
                  {column.label}
                </div>
              </div>
            ))}
            <svg className={styles.links} width={WORLD_W} height={worldH} aria-hidden="true">
              {doc.links.map((link) => {
                const a = pos.get(link.from);
                const b = pos.get(link.to);
                if (!a || !b) return null;
                const x1 = a.x + CARD_W;
                const y1 = a.y + CARD_H / 2;
                const x2 = b.x;
                const y2 = b.y + CARD_H / 2;
                const dx = (x2 - x1) / 2;
                return (
                  <path
                    key={link.id}
                    className={cx(styles.link, lit?.links.has(link.id) && styles.linkLit, lit && !lit.links.has(link.id) && styles.linkDim)}
                    d={`M${x1} ${y1} C${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`}
                  />
                );
              })}
            </svg>
            {doc.cards.map((card) => {
              const p = pos.get(card.id);
              if (!p) return null;
              return (
                <button
                  key={card.id}
                  type="button"
                  className={cx(
                    styles.card,
                    card.id === picked ? styles.picked : lit?.cards.has(card.id) ? styles.lit : lit && styles.dim,
                  )}
                  style={{ left: p.x, top: p.y, width: CARD_W, height: CARD_H }}
                  aria-label={`Light the chain: ${card.text || COLUMNS[card.col].placeholder}`}
                  aria-pressed={card.id === picked}
                  onClick={() => {
                    // A drag that started on a card moves the map instead.
                    if (!moved.current) setPicked(card.id === picked ? null : card.id);
                  }}
                >
                  <span className={card.text ? undefined : styles.placeholder}>
                    {card.text || COLUMNS[card.col].placeholder}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}

        <div className={styles.zoom} role="group" aria-label="Zoom" onPointerDown={(event) => event.stopPropagation()}>
          <button type="button" aria-label="Zoom in" disabled={!view || view.s >= MAX_SCALE - 0.001} onClick={() => zoomTo((view?.s ?? 1) * STEP)}>
            <PlusIcon />
          </button>
          <button type="button" aria-label="Zoom out" disabled={!view || view.s <= minScale + 0.001} onClick={() => zoomTo((view?.s ?? 1) / STEP)}>
            <MinusIcon />
          </button>
          <button
            type="button"
            aria-label="Fit the whole map"
            onClick={() => {
              setEasing(true);
              setView(fitView());
            }}
          >
            <FitIcon />
          </button>
        </div>
      </main>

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
