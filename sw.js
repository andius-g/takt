const CACHE_NAME = 'stempeluhr-v301';
const PRECACHE = [
  './',
  './index.html',
  './stempeluhr-app.js',
  './stempeluhr-app.css',
  './manifest.webmanifest',
  './favicon_32.png',
  './favicon_180.png',
  './favicon_192.png',
  './favicon_512.png',
  './favicon_rose_32.png',
  './favicon_rose_180.png',
  './favicon_rose_192.png',
  './favicon_rose_512.png'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE)).catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(event.request).then((r) => r || caches.match('./index.html')))
  );
});
