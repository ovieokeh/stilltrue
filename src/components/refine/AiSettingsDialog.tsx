'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { InfoTip } from '@/components/ui/InfoTip';
import { cx } from '@/lib/cx';
import { PROVIDERS, providerInfo } from '@/lib/refine/catalog';
import { loadAiSettings, saveAiSettings, type AiSettings } from '@/lib/refine/settings';
import type { RefineErrorInfo } from '@/lib/refine/types';
import styles from './AiSettingsDialog.module.css';

type KeyCheck = { state: 'idle' } | { state: 'checking' } | { state: 'ok' } | { state: 'failed'; message: string };

/** Asks the local server whether these credentials work. Costs no tokens. */
async function checkKey(provider: string, apiKey: string): Promise<KeyCheck> {
  try {
    const response = await fetch('/api/refine/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ provider, apiKey: apiKey.trim() || undefined }),
    });
    if (response.ok) return { state: 'ok' };
    const body = (await response.json().catch(() => null)) as { error?: RefineErrorInfo } | null;
    return { state: 'failed', message: body?.error?.message ?? 'The key check failed.' };
  } catch {
    return { state: 'failed', message: 'Couldn’t reach the app’s server.' };
  }
}

/** Pick a provider and model, and enter an API key. Saved in this browser only. */
export function AiSettingsDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [settings, setSettings] = useState<AiSettings>(() => loadAiSettings());
  const [showKey, setShowKey] = useState(false);
  const [keyCheck, setKeyCheck] = useState<KeyCheck>({ state: 'idle' });
  const [keyInfoOpen, setKeyInfoOpen] = useState(false);
  const ids = { provider: useId(), model: useId(), key: useId() };

  // Any change to what would be tested makes the last result stale.
  const update = (next: AiSettings) => {
    setSettings(next);
    if (next.provider !== settings.provider || next.apiKey !== settings.apiKey) setKeyCheck({ state: 'idle' });
  };
  const info = providerInfo(settings.provider) ?? PROVIDERS[0];

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={`${ids.provider}-title`} onClose={onClose}>
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          saveAiSettings({ ...settings, apiKey: settings.apiKey.trim() });
          dialog.current?.close();
        }}
      >
        <h2 id={`${ids.provider}-title`} className={styles.title}>
          AI settings
        </h2>

        <label className={styles.field} htmlFor={ids.provider}>
          <span>Provider</span>
          <select
            id={ids.provider}
            value={settings.provider}
            onChange={(event) => {
              const next = providerInfo(event.target.value)!;
              update({ provider: next.id, model: next.defaultModel, apiKey: '' });
            }}
          >
            {PROVIDERS.map((provider) => (
              <option key={provider.id} value={provider.id}>
                {provider.label}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.field} htmlFor={ids.model}>
          <span>Model</span>
          <select
            id={ids.model}
            value={settings.model}
            onChange={(event) => update({ ...settings, model: event.target.value })}
          >
            {info.models.map((model) => (
              <option key={model.id} value={model.id}>
                {model.label} — {model.note}
              </option>
            ))}
          </select>
        </label>

        <div className={cx(styles.field, styles.keyField)}>
          <div className={styles.labelRow}>
            <label htmlFor={ids.key}>{info.keyLabel}</label>
            <InfoTip
              label="About your API key"
              open={keyInfoOpen}
              onToggle={() => setKeyInfoOpen((open) => !open)}
              onClose={() => setKeyInfoOpen(false)}
            >
              Stored only in this browser. It goes to this app’s local server, which forwards it to {info.label} for
              each review and never saves it. Leave it empty to use the server’s <code>{info.envVar}</code>.
            </InfoTip>
          </div>
          <div className={styles.keyRow}>
            <input
              id={ids.key}
              type={showKey ? 'text' : 'password'}
              value={settings.apiKey}
              placeholder={info.keyPlaceholder}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => update({ ...settings, apiKey: event.target.value })}
            />
            <button
              type="button"
              className={styles.toggle}
              aria-pressed={showKey}
              onClick={() => setShowKey((value) => !value)}
            >
              {showKey ? 'Hide' : 'Show'}
            </button>
            <button
              type="button"
              className={styles.toggle}
              disabled={keyCheck.state === 'checking'}
              onClick={async () => {
                setKeyCheck({ state: 'checking' });
                setKeyCheck(await checkKey(settings.provider, settings.apiKey));
              }}
            >
              Test key
            </button>
          </div>
          <p
            className={cx(
              styles.check,
              keyCheck.state === 'ok' && styles.checkOk,
              keyCheck.state === 'failed' && styles.checkFailed,
            )}
            role="status"
            aria-live="polite"
          >
            {keyCheck.state === 'checking' ? 'Checking…' : null}
            {keyCheck.state === 'ok'
              ? settings.apiKey.trim()
                ? 'Key works.'
                : `The server’s own credentials work.`
              : null}
            {keyCheck.state === 'failed' ? keyCheck.message : null}
          </p>
        </div>

        <div className={styles.actions}>
          <button type="button" className={styles.secondary} onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button type="submit" className={styles.primary}>
            Save
          </button>
        </div>
      </form>
    </dialog>
  );
}
