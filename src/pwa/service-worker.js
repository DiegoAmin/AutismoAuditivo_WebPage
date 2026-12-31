const cachePrefix = 'musique-offline-';
const cacheName = cachePrefix + '__PWA_REVISION__';
const offlineDocument = '/offline.html';
const publicFiles = {
  [offlineDocument]: { destination: 'document', contentType: 'text/html' },
  '/atmosphere-tokens.css': { destination: 'style', contentType: 'text/css' },
  '/AA_logo.svg': { destination: 'image', contentType: 'image/svg+xml' },
};

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const files = await Promise.all(Object.entries(publicFiles).map(async ([path, { contentType }]) => {
      const response = await fetch(path, { credentials: 'omit', cache: 'reload', redirect: 'error' });
      if (!response.ok || !response.headers.get('Content-Type')?.startsWith(contentType)) {
        throw new Error(`Invalid offline resource: ${path}`);
      }
      return [path, response];
    }));
    const cache = await caches.open(cacheName);
    await Promise.all(files.map(([path, response]) => cache.put(path, response)));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(cachePrefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'ACTIVATE_UPDATE') event.waitUntil(self.skipWaiting());
});

async function fromNetworkOrOffline(request, fallbackPath) {
  try {
    return await fetch(request);
  } catch {
    const cache = await caches.open(cacheName);
    return (await cache.match(fallbackPath)) ?? Response.error();
  }
}

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname === '/api' || url.pathname.startsWith('/api/') || url.pathname.startsWith('/__/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(fromNetworkOrOffline(request, offlineDocument));
  } else if (!url.search && publicFiles[url.pathname]?.destination === request.destination) {
    event.respondWith(fromNetworkOrOffline(request, url.pathname));
  }
});
