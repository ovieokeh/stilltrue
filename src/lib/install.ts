/**
 * Installing StillTrue as an app.
 *
 * Chrome and Edge fire `beforeinstallprompt` once, often before React mounts, so a tiny inline
 * script in <head> keeps the event on `window` until the menu asks for it.
 * Safari never fires it: people install from the Share button (iPhone, iPad) or File menu (Mac),
 * so for those we show steps instead.
 */

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    __installPrompt?: InstallPromptEvent | null;
  }
}

const READY_EVENT = 'stilltrue:installprompt';

/** Runs before first paint (inlined in <head>). */
export const installCaptureScript = `(function(){addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__installPrompt=e;dispatchEvent(new Event('${READY_EVENT}'));});addEventListener('appinstalled',function(){window.__installPrompt=null;dispatchEvent(new Event('${READY_EVENT}'));});})();`;

export type InstallPlatform = 'ios' | 'mac-safari' | 'firefox' | 'chromium';

/** Opened from the home screen or as an installed app. */
export function isInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
}

export function installPlatform(): InstallPlatform {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac; touch points give it away.
  const isIos = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (isIos) return 'ios';
  if (/Firefox\//.test(ua)) return 'firefox';
  if (/Safari\//.test(ua) && !/Chrome\/|Chromium\/|Edg\//.test(ua)) return 'mac-safari';
  return 'chromium';
}

export function hasInstallPrompt(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__installPrompt);
}

/** Calls back whenever the prompt becomes available or is used up. Returns an unsubscribe. */
export function onInstallPromptChange(callback: () => void): () => void {
  window.addEventListener(READY_EVENT, callback);
  return () => window.removeEventListener(READY_EVENT, callback);
}

/** Shows the browser's install dialog. Resolves true if the person installed. */
export async function promptInstall(): Promise<boolean> {
  const event = window.__installPrompt;
  if (!event) return false;
  // The event can only be used once.
  window.__installPrompt = null;
  window.dispatchEvent(new Event(READY_EVENT));
  await event.prompt();
  const { outcome } = await event.userChoice;
  return outcome === 'accepted';
}

/** Production only: in dev a cached page would hide code changes. */
export function registerServiceWorker(): void {
  if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js').catch(() => {
    // Install and offline are extras. The app works without them.
  });
}
