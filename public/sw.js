// Offline support: cache pages and built assets as they're used. Models are cached by the AI library itself.
const V = 'unupload-v2';
const save = (r, res) => { if (res.status === 200) { const c = res.clone(); caches.open(V).then((k) => k.put(r, c)); } return res; }; // never keep an error page
const stem = (p) => p.replace(/[-.][\w-]{8}\.m?js$/, ''); // a script's name without its version
/** Names of the scripts this visitor has used, in any version. */
async function usedScripts() {
  const ks = (await caches.keys()).filter((k) => /^unupload-v\d+$/.test(k));
  return new Set((await Promise.all(ks.map(async (n) => (await (await caches.open(n)).keys()).map((r) => stem(new URL(r.url).pathname))))).flat());
}
/** Keep everything a page needs: its files, the scripts those import, and new versions of the tools this visitor has used before. */
async function keepFiles(html, used) {
  const k = await caches.open(V), seen = new Set();
  const asset = async (a) => {
    if (seen.has(a)) return;
    seen.add(a);
    let res = await k.match(a);
    if (res && a.includes('.worker')) return; // large, and looked through when it was saved
    if (!res) { res = await fetch(a).catch(() => null); if (!res || res.status !== 200) return; await k.put(a, res.clone()); }
    if (!/\.m?js$/.test(a)) return;
    const js = await res.text(), next = new Set([...js.matchAll(/(?:from|import)\s*["'`]\.\/([\w.\-]+\.js)["'`]/g)].map((m) => '/_astro/' + m[1]));
    for (const m of js.matchAll(/["'`](?:\/_astro\/|\.\/)([\w.\-]+\.m?js)["'`]/g)) if (used.has(stem('/_astro/' + m[1]))) next.add('/_astro/' + m[1]);
    await Promise.all([...next].map(asset));
  };
  await Promise.all([...new Set(html.match(/\/_astro\/[\w.\-]+/g))].map(asset));
}
/** The page that is open when this starts was loaded without it: fetch it and the home page once more, so the next visit works offline. */
async function keepOpenPages(used) {
  const k = await caches.open(V), open = (await self.clients.matchAll({ includeUncontrolled: true, type: 'window' })).map((c) => new URL(c.url).pathname);
  for (const p of new Set(['/', ...open])) {
    const res = await fetch(p).catch(() => null);
    if (!res || res.status !== 200) continue;
    await k.put(p, res.clone());
    await keepFiles(await res.text(), used);
  }
}
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  // Old versions go; the vocal remover's model (unupload-models) stays, it is a large download.
  usedScripts().then(async (used) => {
    for (const k of await caches.keys()) if (/^unupload-v\d+$/.test(k) && k !== V) await caches.delete(k);
    await self.clients.claim();
    await keepOpenPages(used);
  })
));
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/dev/')) return; // the developer tools have their own offline copy
  if (r.mode === 'navigate') {
    // Pages: network first so updates show, cache as fallback for offline.
    const page = fetch(r);
    e.waitUntil(page.then(async (res) => { if (res.status === 200) { const html = res.clone().text(); await keepFiles(await html, await usedScripts()); } }).catch(() => {}));
    e.respondWith(page.then((res) => save(u.pathname, res))
      .catch(() => caches.match(u.pathname).then((m) => m || caches.match('/')).then((m) => m || Response.error())));
  } else if (u.pathname.startsWith('/_astro/') || u.pathname === '/favicon.svg' || u.pathname === '/signature.js') {
    // Hashed assets never change: cache first.
    e.respondWith(caches.match(r).then((m) => m || fetch(r).then((res) => save(r, res))));
  }
});
