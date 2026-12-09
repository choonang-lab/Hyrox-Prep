const CACHE = 'hyrox-v244';

// On install — skip waiting so new SW activates immediately
self.addEventListener('install', () => self.skipWaiting());

// On activate — delete any old cache versions
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Network-first: always try to fetch fresh from network,
// fall back to cache only if offline
self.addEventListener('fetch', event => {
  // v244: only this site's GETs. GitHub backup calls (api.github.com, with the token) are never cached.
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then(response => {
        const clone = response.clone();
        caches.open(CACHE).then(cache => cache.put(event.request, clone));
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
