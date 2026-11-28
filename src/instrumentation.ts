/** Finishes a pending restore before serving requests, then starts nightly backups and email nudges. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { finishPendingRestore } = await import('@/lib/server/db');
  finishPendingRestore();
  const { startBackups } = await import('@/lib/server/backup');
  startBackups();
  const { startNudges } = await import('@/lib/server/nudges');
  startNudges();
}
