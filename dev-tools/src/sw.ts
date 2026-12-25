// Saves the developer tools (/dev/) for offline use. The rest of the site has its own service worker and caches, which stay as they are. Pages come from this copy first, so after the first visit nothing needs the network.
declare const VERSION: string; declare const FILES: string[];
const sw = self as unknown as ServiceWorkerGlobalScope;
const CACHE = 'unupload-dev-' + VERSION;
sw.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
sw.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('unupload-dev-') && k !== CACHE).map((k) => caches.delete(k))))));
sw.addEventListener('message', (e) => { if (e.data === 'activate') void sw.skipWaiting(); });
sw.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(u.pathname)) ?? fetch(e.request)));
});
