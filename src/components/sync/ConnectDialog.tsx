'use client';

import { useState } from 'react';
import { Dialog, dialogStyles } from '@/components/ui/Dialog';
import { LinkedCardsIcon } from '@/components/ui/icons';
import { connectorUrl } from '@/lib/sync/client';
import type { SyncApi } from '@/lib/sync/useSync';
import styles from './ConnectDialog.module.css';

const ago = (iso: string | null) => {
  if (!iso) return 'not yet';
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours} h ago` : new Date(iso).toLocaleDateString();
};

/**
 * Turns on syncing with the server's key, then shows the connector URL to paste into ChatGPT or Claude.
 * When the map changed both here and on the server, it asks which copy to keep.
 */
export function ConnectDialog({ sync, onClose }: { sync: SyncApi; onClose: () => void }) {
  const [key, setKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!sync.key) {
    const connect = async () => {
      if (!key.trim() || busy) return;
      setBusy(true);
      const failure = await sync.connect(key);
      setBusy(false);
      setError(failure?.message ?? null);
    };
    return (
      <Dialog
        title="Connect an assistant"
        subtitle="Let ChatGPT or Claude read your map, guide you with it, and save moments, tests and check-ins. Your map is copied to the StillTrue server so they can reach it."
        icon={<LinkedCardsIcon size={20} />}
        onSubmit={() => void connect()}
        onClose={onClose}
        footer={
          <>
            <span className={dialogStyles.grow} />
            <button type="button" className={dialogStyles.secondary} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={dialogStyles.primary} disabled={!key.trim() || busy}>
              {busy ? 'Connecting…' : 'Connect'}
            </button>
          </>
        }
      >
        <label className={dialogStyles.field}>
          <span className={dialogStyles.label}>Sync key</span>
          <input
            className={dialogStyles.input}
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={key}
            onChange={(event) => setKey(event.target.value)}
          />
        </label>
        <p className={styles.note}>
          The key set as <code>STILLTRUE_SYNC_KEY</code> on your server. Use the same key on each device.
        </p>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </Dialog>
    );
  }

  const url = connectorUrl(sync.key);
  const statusLine =
    sync.status === 'conflict'
      ? 'Your map changed here and on the server. Choose which to keep.'
      : sync.status === 'error'
        ? `Not synced: ${sync.error?.message ?? 'something went wrong'}`
        : sync.status === 'syncing'
          ? 'Syncing…'
          : `Synced ${ago(sync.syncedAt)}.`;

  return (
    <Dialog
      title="Assistant connected"
      subtitle={statusLine}
      icon={<LinkedCardsIcon size={20} />}
      onSubmit={onClose}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={dialogStyles.quiet} onClick={sync.disconnect}>
            Stop syncing here
          </button>
          <span className={dialogStyles.grow} />
          <button type="submit" className={dialogStyles.primary}>
            Done
          </button>
        </>
      }
    >
      {sync.conflict ? (
        <div className={styles.conflict}>
          <p>
            The server copy was saved {ago(sync.conflict.updatedAt)} and has {sync.conflict.doc.cards.length} cards.
          </p>
          <div className={styles.choices}>
            <button type="button" className={dialogStyles.secondary} onClick={() => void sync.resolve('server')}>
              Use the server copy
            </button>
            <button type="button" className={dialogStyles.secondary} onClick={() => void sync.resolve('local')}>
              Keep this device’s
            </button>
          </div>
        </div>
      ) : null}
      <div className={dialogStyles.field}>
        <span className={dialogStyles.label}>Connector URL</span>
        <div className={styles.copyRow}>
          <input className={dialogStyles.input} readOnly value={url} onFocus={(event) => event.target.select()} />
          <button
            type="button"
            className={dialogStyles.secondary}
            onClick={() => {
              void navigator.clipboard?.writeText(url).then(() => setCopied(true));
            }}
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
      <ul className={styles.steps}>
        <li>
          <b>ChatGPT:</b> Settings → Apps → add a custom connector (in developer mode if asked). Paste the URL, with no
          authentication.
        </li>
        <li>
          <b>Claude:</b> Settings → Connectors → Add custom connector. Paste the URL.
        </li>
        <li>Then ask it something like “What’s due in StillTrue?”</li>
      </ul>
      <p className={styles.note}>Keep this URL private. Anyone with it can read your map and add to your tests.</p>
    </Dialog>
  );
}
