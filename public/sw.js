const CACHE_NAME = 'ieltslingo-v16';
const SCOPE_PATH = new URL(self.registration.scope).pathname.replace(/\/$/, '');
const PRECACHE = [
  `${SCOPE_PATH}/`,
  `${SCOPE_PATH}/index.html`,
  `${SCOPE_PATH}/icon.svg`,
  `${SCOPE_PATH}/icon-192.png`,
  `${SCOPE_PATH}/icon-512.png`,
  `${SCOPE_PATH}/apple-touch-icon.png`,
  `${SCOPE_PATH}/manifest.webmanifest`,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(PRECACHE.map((url) => cache.add(url)))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const relPath = SCOPE_PATH && url.pathname.startsWith(SCOPE_PATH)
    ? url.pathname.slice(SCOPE_PATH.length)
    : url.pathname;

  // Never cache cloud API / auth calls
  if (relPath.startsWith('/api/')) return;

  // Immutable hashed assets & audio MP3s -> cache-first for fast, rock-solid offline playback
  if (relPath.startsWith('/assets/') || relPath.startsWith('/audio/')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const fresh = await fetch(request);
        if (fresh.ok) cache.put(request, fresh.clone());
        return fresh;
      })
    );
    return;
  }

  // HTML / manifest / sw -> network-first with cache fallback
  event.respondWith(
    fetch(request)
      .then((res) => {
        if (res.ok && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(request, clone));
        }
        return res;
      })
      .catch(() =>
        caches.match(request, { ignoreSearch: true }).then((c) => c || caches.match(`${SCOPE_PATH}/`))
      )
  );
});
