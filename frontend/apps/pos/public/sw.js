const CACHE_NAME = 'accounting-pos-shell-v2';

function scopedUrl(relPath) {
  return new URL(relPath, self.registration.scope).toString();
}

self.addEventListener('install', (event) => {
  const shellUrls = [scopedUrl('./'), scopedUrl('./index.html'), scopedUrl('./manifest.webmanifest')];
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(shellUrls)).then(() => self.skipWaiting())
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
  const { request } = event;
  const url = new URL(request.url);

  // Never intercept or cache API / WebSocket traffic — Dexie.js handles offline order queueing cleanly
  if (request.method !== 'GET' || url.pathname.startsWith('/api/') || url.pathname.startsWith('/broadcasting/')) {
    return;
  }

  // Navigation requests fall back to cached app shell when offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match(scopedUrl('./index.html')))
    );
    return;
  }

  // CacheFirst for static JS/CSS/font assets
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        return cached;
      }
      return fetch(request).then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      });
    })
  );
});
