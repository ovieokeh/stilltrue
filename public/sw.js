// StillTrue service worker. It makes the app installable and lets it open offline.
// The public shell loads network first. Built assets are cached and reused.
// APIs and pages with sign-in or unsubscribe data go straight to the network.

const VERSION = 'v2';
const PAGES = `stilltrue-pages-${VERSION}`;
const ASSETS = `stilltrue-assets-${VERSION}`;
const PUBLIC_PAGES = new Set(['/', '/map', '/map?example', '/privacy']);

self.addEventListener('install', (event) => {
  event.waitUntil(
    networkFirst(new Request(new URL('/map', self.location.origin)))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter(isOldStillTrueCache).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('authorization')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    if (PUBLIC_PAGES.has(url.pathname + url.search)) event.respondWith(networkFirst(request));
    return;
  }
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(cacheFirst(request));
  }
});

function isOldStillTrueCache(key) {
  return (key.startsWith('stilltrue-pages-') && key !== PAGES) || (key.startsWith('stilltrue-assets-') && key !== ASSETS);
}

async function cachePublicResponse(cache, request, response) {
  const cacheControl = response.headers.get('cache-control') || '';
  if (response.ok && !response.redirected && !/(?:^|,)\s*(?:private|no-store)\b/i.test(cacheControl)) {
    await cache.put(request, response.clone()).catch(() => {});
  }
}

async function networkFirst(request) {
  const cache = await caches.open(PAGES);
  try {
    const response = await fetch(request, { credentials: 'omit', cache: 'no-store' });
    await cachePublicResponse(cache, request, response);
    return response;
  } catch (error) {
    const cached = (await cache.match(request)) || (await cache.match('/map'));
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSETS);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request, { credentials: 'omit' });
  await cachePublicResponse(cache, request, response);
  return response;
}
