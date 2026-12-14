// Offline support: cache pages and built assets as they're used. Models are cached by the AI library itself.
const V = 'unupload-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('unupload-') && k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (r.mode === 'navigate') {
    // Pages: network first so updates show, cache as fallback for offline.
    e.respondWith(fetch(r).then((res) => { const c = res.clone(); caches.open(V).then((k) => k.put(r, c)); return res; })
      .catch(() => caches.match(r).then((m) => m || caches.match('/'))));
  } else if (u.pathname.startsWith('/_astro/') || u.pathname === '/favicon.svg' || u.pathname === '/signature.js') {
    // Hashed assets never change: cache first.
    e.respondWith(caches.match(r).then((m) => m || fetch(r).then((res) => { const c = res.clone(); caches.open(V).then((k) => k.put(r, c)); return res; })));
  }
});
