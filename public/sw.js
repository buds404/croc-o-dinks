// Offline support. Pages are network-first so updates show up right away;
// everything else (hashed JS, CSS, fonts, icons) is cache-first.
// The build stamps BUILD and PRECACHE (see vite.config.js), so every deploy gets a
// fresh cache and the previous one is cleared out on activate.
const BUILD = '__BUILD__';
const PRECACHE = ['__PRECACHE__'];
const CACHE = `croc-o-dinks-${BUILD}`;

self.addEventListener('install', (event) => {
  const files = PRECACHE[0] === '__PRECACHE__' ? ['./', './manifest.webmanifest'] : PRECACHE;
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(files)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('croc-o-dinks-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./', copy));
          return res;
        })
        .catch(() => caches.match('./')),
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
