'use client';

import { useEffect, useState } from 'react';
import styles from './UpdateBanner.module.css';

/** Check this often while the app stays open, as well as each time it comes back into view. */
const CHECK_EVERY_MS = 30 * 60 * 1000;

/**
 * "A new version is ready" with a Reload button. An installed phone app can stay open for days,
 * so it compares its build with the server's when it comes back into view, and every half hour.
 */
export function UpdateBanner() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const mine = process.env.STILLTRUE_BUILD;
    if (!mine || process.env.NODE_ENV !== 'production') return;
    const check = async () => {
      try {
        const { build } = (await fetch('/api/version', { cache: 'no-store' }).then((r) => r.json())) as { build?: string };
        if (build && build !== mine) setReady(true);
      } catch {
        // Offline: check again later.
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check();
    };
    void check();
    const timer = window.setInterval(() => void check(), CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  if (!ready) return null;
  return (
    <div className={styles.banner} role="status">
      <span>A new version of StillTrue is ready.</span>
      <button type="button" onClick={() => window.location.reload()}>
        Reload
      </button>
    </div>
  );
}
