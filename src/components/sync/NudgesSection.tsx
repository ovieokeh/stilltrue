'use client';

import { useEffect, useState } from 'react';
import { dialogStyles } from '@/components/ui/Dialog';
import styles from './AccountDialog.module.css';

/** In Account: opt in to email reminders when a check-in or planned test is due. */
export function NudgesSection({ email }: { email: string }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetch('/api/account/nudges', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((settings: { enabled: boolean } | null) => setEnabled(settings?.enabled ?? false))
      .catch(() => setEnabled(false));
  }, []);

  const toggle = async (next: boolean) => {
    setError(null);
    setEnabled(next);
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const response = await fetch('/api/account/nudges', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: next, timeZone }),
    }).catch(() => null);
    if (!response?.ok) {
      setEnabled(!next);
      setError('That didn’t save. Try again.');
    }
  };

  return (
    <div className={dialogStyles.field}>
      <label className={styles.toggle}>
        <input type="checkbox" checked={!!enabled} disabled={enabled === null} onChange={(event) => void toggle(event.target.checked)} />
        <span>Email me when a check-in or planned test is due</span>
      </label>
      <p className={styles.note}>
        To {email}, at most once a day, in the daytime. The emails don’t include anything from your map.
      </p>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
