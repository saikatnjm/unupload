// The update flow with a real second version: nothing changes until the user asks, a broken update leaves the old copy working,
// and other open tabs keep their text. Works on a copy of dist/, so the real build is not touched.
import { chromium, firefox } from 'playwright-core';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { start } from '../../scripts/serve.mjs';
const dir = mkdtempSync(join(tmpdir(), 'kb-update-')), from = new URL('../../../dist/', import.meta.url);
let failed = 0, port = Number(process.env.PORT ?? 4820);
for (const [name, type, exe] of [['Chromium', chromium, process.env.CHROME], ['Firefox', firefox, process.env.FIREFOX]]) {
  if (!exe) continue;
  const dist = join(dir, 'dist'), dev = join(dist, 'dev'), worker = join(dev, 'sw.js'); rmSync(dist, { recursive: true, force: true }); cpSync(from, dist, { recursive: true });
  const good = readFileSync(worker, 'utf8'), server = await start(++port, undefined, dist), base = `http://localhost:${port}/dev`, b = await type.launch({ executablePath: exe, headless: true });
  const step = async (what, f) => { try { await f(); console.log(`${name}  ok   ${what}`); } catch (e) { failed++; console.log(`${name}  FAIL ${what}: ${e.message.split('\n').slice(0, 4).join(' | ')}`); } };
  const c = await b.newContext(), p = await c.newPage(), other = await c.newPage(); p.setDefaultTimeout(8000); other.setDefaultTimeout(8000);
  const h1 = () => p.locator('h1').innerText(), said = (t) => p.locator('#offline-status', { hasText: t }).waitFor(), caches_ = () => p.evaluate(async () => (await caches.keys()).length);
  await p.goto(base + '/about'); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await said('is saved');
  await step('an update that cannot be saved leaves the old copy working', async () => {
    writeFileSync(worker, good.replace('["/dev/",', '["/dev/","/dev/missing-file.js",')); await p.click('#update'); await said('could not be saved'); assert.equal(await caches_(), 1);
    await p.goto(base + '/uuid-generator'); await p.click('#make'); await p.goto(base + '/about');
  });
  await step('a new version waits until the user asks for it', async () => {
    for (const f of readdirSync(dev)) if (f.endsWith('.html')) writeFileSync(join(dev, f), readFileSync(join(dev, f), 'utf8').replace('</h1>', ' v2</h1>'));
    const v = /"unupload-dev-"\+"([0-9a-f]{12})"|"unupload-dev-([0-9a-f]{12})"/.exec(good); assert.ok(v, 'version not found in sw.js'); writeFileSync(worker, good.replaceAll(v[1] ?? v[2], '222222222222'));
    await other.goto(base + '/json-formatter'); await other.fill('#in', '{"mine":1}'); await p.goto(base + '/about'); assert.doesNotMatch(await h1(), /v2/);
    await p.click('#update'); await said('A new version is ready'); await p.reload(); assert.doesNotMatch(await h1(), /v2/);
  });
  await step('"Use it now" switches, and the other tab keeps its text and works', async () => {
    await p.click('#update'); await p.click('#offline-status button'); await p.locator('h1', { hasText: 'v2' }).waitFor(); assert.equal(await caches_(), 1);
    assert.equal(await other.inputValue('#in'), '{"mine":1}'); await other.fill('#in', '{"mine":[1,2]}'); await other.locator('#status', { hasText: '4 values' }).waitFor();
  });
  await b.close(); server.closeAllConnections(); server.close();
}
rmSync(dir, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
