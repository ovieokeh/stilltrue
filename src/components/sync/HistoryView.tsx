'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftIcon, ChevronLeftIcon, ChevronRightIcon } from '@/components/ui/icons';
import { diffMaps } from '@/lib/map/diff';
import type { MapDoc } from '@/lib/map/types';
import { fetchHistory, fetchSnapshot, isSyncError, restoreVersion, type HistoryEntry } from '@/lib/sync/client';
import { useWorkspace } from '@/lib/workspace/context';
import { MapCanvas } from '../map/MapCanvas';
import styles from './HistoryView.module.css';

const WHO: Record<HistoryEntry['source'], string> = {
  app: 'You, in the app',
  assistant: 'Your assistant',
  restore: 'Restored',
};

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

interface HistoryViewProps {
  /** A version was restored on the server; pull it into the app. */
  onRestored: () => void;
  onClose: () => void;
}

/**
 * The map over time: slide through its versions, see what changed in each (changed cards in amber),
 * and put an earlier version back. Restoring is saved as a new version, so it can be undone too.
 */
export function HistoryView({ onRestored, onClose }: HistoryViewProps) {
  const { request, isCurrent } = useWorkspace();
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [docs, setDocs] = useState<ReadonlyMap<number, MapDoc>>(() => new Map());
  const [picked, setPicked] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    void fetchHistory(request).then((result) => {
      if (!isCurrent()) return;
      if (isSyncError(result)) return setError(result.message);
      setEntries(result.entries);
      setIndex(Math.max(0, result.entries.length - 1));
    });
  }, [isCurrent, request]);

  // Load this version and the one before it (to show what changed).
  const entry = entries?.[index];
  const previous = entries?.[index - 1];
  useEffect(() => {
    for (const seq of [entry?.seq, previous?.seq]) {
      if (!seq || docs.has(seq)) continue;
      void fetchSnapshot(request, seq).then((result) => {
        if (isCurrent() && !isSyncError(result)) setDocs((current) => new Map(current).set(seq, result.doc));
      });
    }
  }, [docs, entry?.seq, previous?.seq, isCurrent, request]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const doc = entry ? docs.get(entry.seq) : undefined;
  const before = previous ? docs.get(previous.seq) : null;
  const changed = useMemo(
    () => (doc && before !== undefined ? diffMaps(before, doc).cards : new Set<string>()),
    [before, doc],
  );
  const latest = !!entries && index === entries.length - 1;

  const go = (next: number) => {
    if (!entries) return;
    setIndex(Math.max(0, Math.min(entries.length - 1, next)));
    setConfirming(false);
    setPicked(null);
  };

  const restore = async () => {
    if (!entry) return;
    setRestoring(true);
    const result = await restoreVersion(request, entry.seq);
    if (!isCurrent()) return;
    setRestoring(false);
    if (isSyncError(result)) return setError(result.message);
    onRestored();
  };

  return (
    <div className={styles.view} role="dialog" aria-modal="true" aria-labelledby="history-title">
      <nav className={styles.top}>
        <button type="button" className={styles.iconButton} aria-label="Close history" onClick={onClose}>
          <ArrowLeftIcon size={18} />
        </button>
        <h1 id="history-title" className={styles.title}>
          History
        </h1>
      </nav>

      {/* Wait for the version before too, so the first view can open on what changed. */}
      {doc && before !== undefined ? (
        <MapCanvas
          key={entry?.seq}
          doc={doc}
          picked={picked}
          onPick={setPicked}
          highlight={changed}
          focusCard={changed.values().next().value ?? null}
          label={`The map as it was in version ${entry?.seq}`}
        />
      ) : (
        <div className={styles.empty}>
          {error ?? (entries && !entries.length ? 'No history yet. It starts with your next change.' : 'Loading…')}
        </div>
      )}

      {entries && entry ? (
        <section className={styles.panel} aria-live="polite">
          <div className={styles.scrub}>
            <button type="button" className={styles.iconButton} aria-label="Older version" disabled={index === 0} onClick={() => go(index - 1)}>
              <ChevronLeftIcon size={18} />
            </button>
            <input
              type="range"
              min={0}
              max={entries.length - 1}
              value={index}
              aria-label="Version"
              aria-valuetext={`Version ${entry.seq}, ${when(entry.at)}`}
              onChange={(event) => go(Number(event.target.value))}
            />
            <button
              type="button"
              className={styles.iconButton}
              aria-label="Newer version"
              disabled={latest}
              onClick={() => go(index + 1)}
            >
              <ChevronRightIcon size={18} />
            </button>
          </div>
          <p className={styles.meta}>
            #{entry.seq} · {when(entry.at)} · {WHO[entry.source]}
            {latest ? ' · Now' : ''}
          </p>
          <ul className={styles.summary}>
            {entry.summary.slice(0, 5).map((line, i) => (
              <li key={i}>{line}</li>
            ))}
            {entry.summary.length > 5 ? <li>and {entry.summary.length - 5} more</li> : null}
          </ul>
          {latest ? null : confirming ? (
            <div className={styles.confirm}>
              <p>The map goes back to how it was here. Today’s map stays in the history, so you can undo this.</p>
              <div className={styles.actions}>
                <button type="button" className={styles.secondary} onClick={() => setConfirming(false)}>
                  Cancel
                </button>
                <button type="button" className={styles.primary} disabled={restoring} onClick={() => void restore()}>
                  {restoring ? 'Restoring…' : 'Restore'}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className={styles.secondary} onClick={() => setConfirming(true)}>
              Restore this version
            </button>
          )}
          {error ? (
            <p className={styles.error} role="alert">
              {error}
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
