/* eslint-env serviceworker */
/* eslint-disable no-restricted-globals -- `self` is how a service worker refers to itself */
/* Offline support for the website (registered in src/index.js; the desktop app does not use it).
   Stores only this site's own files. Nothing a user types or opens passes through here.
   - Pages: network first, so an update shows at once; the stored copy is used when offline.
   - /static/: file names contain a content hash, so a stored copy is always right.
   - Everything else from this site (icons, text recognition data): network first, then stored copy. */
const CACHE = 'dxjsutils-v1';

const storable = (res) => res.status === 200 && res.type === 'basic' && !res.redirected;

// Failing to store a copy (for example, no space left) must never break the page itself.
async function keep(cache, request, res) {
  if (!storable(res)) return;
  try {
    await cache.put(request, res.clone());
  } catch (e) {
    // no copy this time
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const manifest = await (await fetch('/asset-manifest.json', { cache: 'no-cache' })).json();
      await cache.addAll(['/', ...manifest.entrypoints.map((p) => `/${p.replace(/^\.?\//, '')}`)]);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// After an update, drop stored files that the current build no longer contains.
async function prune() {
  const res = await fetch('/asset-manifest.json', { cache: 'no-cache' });
  if (!res.ok) return;
  const current = new Set(Object.values((await res.json()).files).map((p) => new URL(p, self.location.origin + '/').pathname));
  const cache = await caches.open(CACHE);
  const old = (await cache.keys()).filter((r) => {
    const { pathname } = new URL(r.url);
    return pathname.startsWith('/static/') && !current.has(pathname);
  });
  await Promise.all(old.map((r) => cache.delete(r)));
}

async function networkFirst(request, fallback) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    await keep(cache, request, res);
    return res;
  } catch (e) {
    const hit = (await cache.match(request)) || (fallback && (await cache.match(fallback)));
    if (hit) return hit;
    throw e;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  await keep(cache, request, res);
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    // Only a whole page falls back to the app, never a frame such as the Code Playground.
    event.respondWith(networkFirst(request, request.destination === 'document' ? '/' : null));
    event.waitUntil(prune().catch(() => {}));
  } else if (url.pathname.startsWith('/static/')) event.respondWith(cacheFirst(request));
  else event.respondWith(networkFirst(request));
});
