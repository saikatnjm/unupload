// The two service workers side by side: the main site's (/) and the developer tools' (/dev/). Neither may break or delete the other's
// offline copy, no analytics may load under /dev/, and every kind of page prints the console signature.
import { chromium, firefox } from 'playwright-core';
import assert from 'node:assert/strict';
import { start } from '../../scripts/serve.mjs';
let failed = 0, port = Number(process.env.PORT ?? 4840);
for (const [name, type, exe] of [['Chromium', chromium, process.env.CHROME], ['Firefox', firefox, process.env.FIREFOX]]) {
  if (!exe) continue;
  const urls = []; let server = await start(++port, (r) => urls.push(r.url)); const base = `http://localhost:${port}`, b = await type.launch({ executablePath: exe, headless: true });
  const step = async (what, f) => { try { await f(); console.log(`${name}  ok   ${what}`); } catch (e) { failed++; console.log(`${name}  FAIL ${what}: ${e.message.split('\n').slice(0, 6).join(' | ')}`); } };
  const c = await b.newContext(), p = await c.newPage(); p.setDefaultTimeout(8000);
  const out = [], logs = []; p.on('console', (m) => logs.push(m.text())); p.on('pageerror', (e) => logs.push('ERROR ' + e));
  await c.route(/^https:/, (r) => { out.push(r.request().frame().url() + ' > ' + r.request().url()); return r.abort(); });
  const keys = () => p.evaluate(async () => (await caches.keys()).sort());
  const stop = () => new Promise((ok) => { server.closeAllConnections(); server.close(ok); });
  const controlled = () => p.waitForFunction(() => navigator.serviceWorker.controller).then(() => p.evaluate(() => new URL(navigator.serviceWorker.controller.scriptURL).pathname));
  await step('each part gets its own service worker and its own caches', async () => {
    await p.goto(base + '/'); assert.equal(await controlled(), '/sw.js'); await p.reload(); await p.goto(base + '/compress-image'); await p.waitForTimeout(500);
    await p.goto(base + '/dev/'); await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration('/dev/'); for (let i = 0; i < 80 && !r?.active; i++) await new Promise((ok) => setTimeout(ok, 100)); }); await p.waitForTimeout(500); await p.reload(); assert.equal(await controlled(), '/dev/sw.js');
    const k = await keys(); assert.ok(k.some((x) => /^unupload-v\d+$/.test(x)) && k.filter((x) => x.startsWith('unupload-dev-')).length === 1, k.join());
    await p.goto(base + '/'); assert.equal(await controlled(), '/sw.js');
  });
  await step('with the server stopped, both parts still open', async () => {
    await stop();
    for (const [u, h] of [['/', /never upload/], ['/dev/json-formatter', /./], ['/compress-image', /./], ['/dev/', /./], ['/dev/compare', /./]]) { await p.goto(base + u); assert.match(await p.locator('h1').innerText(), h); assert.equal(new URL(p.url()).pathname, u); }
    server = await start(port, (r) => urls.push(r.url));
  });
  await step('removing the developer copy leaves the rest of the site alone', async () => {
    await p.goto(base + '/dev/about'); await p.locator('#offline-status', { hasText: 'is saved' }).waitFor(); const before = (await keys()).filter((k) => !k.startsWith('unupload-dev-'));
    await p.click('#remove'); await p.locator('#offline-status', { hasText: 'Removed' }).waitFor(); assert.deepEqual(await keys(), before);
    assert.deepEqual(await p.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname)), ['/']);
    await stop(); await p.goto(base + '/compress-image'); assert.ok(await p.locator('h1').isVisible()); server = await start(port, (r) => urls.push(r.url));
  });
  await step('no request leaves for another site from a page under /dev/', async () => assert.deepEqual(out.filter((x) => x.includes('/dev/')), []));
  await step('the signature is in the console on every kind of page, and nothing else is', async () => {
    for (const u of ['/', '/compress-image', '/privacy', '/nothing', '/dev/', '/dev/sql-formatter', '/dev/licences', '/dev/nothing']) {
      logs.length = 0; await p.goto(base + u); await p.waitForTimeout(250); const t = logs.join('\n');
      assert.match(t, /saikatroy\.netlify\.app/, u); assert.match(t, /buymeacoffee\.com\/njmsaikat/, u); assert.equal(t.match(/Made by Saikat/g).length, 1, u);
      const rest = logs.filter((l) => /error|refused|violat|blocked/i.test(l) && !/404|cloudflareinsights|ERR_FAILED/.test(l)); assert.deepEqual(rest, [], u);
    }
  });
  await b.close(); server.closeAllConnections(); server.close();
}
process.exit(failed ? 1 : 0);
