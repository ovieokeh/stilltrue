'use client';

import { useCallback, useEffect, useState } from 'react';
import { dialogStyles } from '@/components/ui/Dialog';
import { useWorkspace } from '@/lib/workspace/context';
import styles from './AccountDialog.module.css';

interface Assistant {
  clientId: string;
  name: string;
  host: string;
  connectedAt: string;
  lastActiveAt: string | null;
}

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/**
 * In Account: the address to give an assistant, the assistants connected now, and Disconnect.
 * Disconnecting ends access at once (the MCP route checks the connection on every request).
 */
export function AssistantsSection() {
  const { request, isCurrent } = useWorkspace();
  const [assistants, setAssistants] = useState<Assistant[] | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const address = typeof window === 'undefined' ? '' : `${window.location.origin}/api/mcp`;

  const load = useCallback(async () => {
    const response = await request('/api/account/assistants').catch(() => null);
    const body = response?.ok ? ((await response.json()) as { assistants: Assistant[] }) : null;
    if (isCurrent()) setAssistants(body?.assistants ?? []);
  }, [isCurrent, request]);

  useEffect(() => {
    void load();
  }, [load]);

  const copy = async () => {
    await navigator.clipboard?.writeText(address).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const disconnect = async (clientId: string) => {
    setError(null);
    const response = await request('/api/account/assistants', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId }),
    }).catch(() => null);
    if (!isCurrent()) return;
    if (!response?.ok) setError('That didn’t work. Try again.');
    await load();
  };

  return (
    <div className={dialogStyles.field}>
      <span className={dialogStyles.label}>Assistants</span>
      <p className={styles.note}>
        To let ChatGPT or Claude use your map, add a connector (or custom MCP server) with this address, then sign in when it asks.
      </p>
      <div className={styles.address}>
        <code>{address}</code>
        <button type="button" className={dialogStyles.secondary} onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      {assistants?.length ? (
        <ul className={styles.assistants}>
          {assistants.map((assistant) => (
            <li key={assistant.clientId}>
              <span>
                <b>{assistant.name}</b>
                <span className={styles.note}>
                  {assistant.host ? `${assistant.host} · ` : ''}connected {day(assistant.connectedAt)}
                  {assistant.lastActiveAt ? ` · last used ${day(assistant.lastActiveAt)}` : ''}
                </span>
              </span>
              <button type="button" className={dialogStyles.secondary} onClick={() => void disconnect(assistant.clientId)}>
                Disconnect
              </button>
            </li>
          ))}
        </ul>
      ) : assistants ? (
        <p className={styles.note}>No assistants connected.</p>
      ) : null}
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
