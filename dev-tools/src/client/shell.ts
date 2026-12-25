// Loaded on every page under /dev/: theme choice and offline copy. The rest of the site has its own service worker, which must not be touched here.
const SCOPE = '/dev/', mine = (r?: ServiceWorkerRegistration) => (r && new URL(r.scope).pathname === SCOPE ? r : undefined), copies = async () => (await caches.keys()).filter((k) => k.startsWith('unupload-dev-'));

const pick = document.querySelector<HTMLSelectElement>('#theme')!;
try { pick.value = localStorage.getItem('theme') ?? 'system'; } catch { /* storage blocked: the theme just is not remembered */ }
pick.addEventListener('change', () => {
  const v = pick.value;
  if (v === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = v;
  try { if (v === 'system') localStorage.removeItem('theme'); else localStorage.setItem('theme', v); } catch { /* see above */ }
});

if ('serviceWorker' in navigator && window.isSecureContext) {
  // About page: "remove" must stay removed until the next visit, so that page does not register again by itself.
  const say = document.querySelector<HTMLElement>('#offline-status');
  const check = document.querySelector<HTMLButtonElement>('#update'), remove = document.querySelector<HTMLButtonElement>('#remove');
  const ready = navigator.serviceWorker.register('/dev/sw.js', { updateViaCache: 'none' }).catch(() => null);
  if (say && check && remove) {
    const show = async () => { const r = mine(await navigator.serviceWorker.getRegistration(SCOPE)); say.textContent = r?.active && (await copies()).length ? 'The offline copy is saved in this browser.' : r ? 'Saving the offline copy…' : 'No offline copy is saved in this browser.'; };
    void ready.then((r) => { const w = r?.installing ?? r?.waiting; w?.addEventListener('statechange', () => void show()); return show(); });
    check.addEventListener('click', async () => {
      say.textContent = 'Checking…';
      const reg = await ready;
      if (!reg) { say.textContent = 'This browser blocked the offline copy.'; return; }
      try { await reg.update(); } catch { say.textContent = 'Could not check. You may be offline.'; return; }
      const next = reg.installing ?? reg.waiting;
      if (!next) { say.textContent = 'You have the newest version.'; return; }
      const offer = () => {
        if (next.state === 'redundant') say.textContent = 'The new version could not be saved. Your copy still works. Try again later.';
        if (next.state !== 'installed') return;
        say.textContent = 'A new version is ready. ';
        const b = document.createElement('button');
        b.textContent = 'Use it now';
        b.onclick = () => { navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true }); next.postMessage('activate'); };
        say.append(b);
      };
      next.addEventListener('statechange', offer); offer();
    });
    remove.addEventListener('click', async () => {
      await mine(await navigator.serviceWorker.getRegistration(SCOPE))?.unregister();
      for (const k of await copies()) await caches.delete(k);
      check.disabled = remove.disabled = true;
      say.textContent = 'Removed. A new copy is saved the next time you open a page here.';
    });
  }
}
