// StillTrue service worker. It makes the app installable and lets it open offline.
// Pages: network first, so a deploy shows up on the next load; the cached copy is the offline fallback.
// Built assets (/_next/static) have hashed names, so they are cached once and reused.
// Everything else, including /api, goes straight to the network.

const VERSION = 'v1';
const PAGES = `stilltrue-pages-${VERSION}`;
const ASSETS = `stilltrue-assets-${VERSION}`;

self.addEventListener('install', (event) => {
  // Cache the map page up front so the installed app opens offline even before a second visit.
  event.waitUntil(
    caches
      .open(PAGES)
      .then((cache) => cache.add('/map'))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== PAGES && key !== ASSETS).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(cacheFirst(request));
  }
});

async function networkFirst(request) {
  const cache = await caches.open(PAGES);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = (await cache.match(request, { ignoreSearch: true })) || (await cache.match('/map'));
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSETS);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}
