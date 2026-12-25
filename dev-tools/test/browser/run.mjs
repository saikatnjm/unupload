// Drives the built site in real browsers. Needs: npm run build, and one or both of
//   CHROME=/path/to/a/chromium-based/browser   FIREFOX=/path/to/playwright/firefox
// Optional: SHOTS=folder for screenshots.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, firefox } from 'playwright-core';
import { start } from '../../scripts/serve.mjs';

const SECRET = 'sk_live_UNUPLOAD_CANARY_7f3a', shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'unupload-')), bigFile = join(tmp, 'big.json'), badFile = join(tmp, 'latin1.json');
const MB = Number(process.env.MB ?? 50);
writeFileSync(badFile, Buffer.from([0x22, 0xe9, 0x22]));

// GROUP=json|big|tools|privacy|phone|tablet|desktop runs one independent part. Parts can run at the same time.
const GROUPS = { json: /^JSON: (?!\d+ MB file)/, big: /^JSON: \d+ MB file/, tools: /^(SQL|UUID|Cron|Theme|Time|Base64|URL|JWT|Compare|Regex)/, privacy: /^(Privacy|Offline|No errors)/, phone: /^Layout.* 360px/, tablet: /^Layout.* 768px/, desktop: /^Layout.* 1366px/ };
const group = process.env.GROUP, only = new RegExp(process.env.ONLY ?? ''), run = (name) => (!group || GROUPS[group].test(name)) && only.test(name);
if (group && !GROUPS[group]) throw new Error('Unknown GROUP');
if (run(`JSON: ${MB} MB file`)) { const row = (i) => `{"id":${9007199254740993n + BigInt(i)},"name":"User ${i}","email":"user${i}@example.com","tags":["a","b"],"score":${i}.50,"active":true,"note":null}`; const parts = []; let len = 0; for (let i = 0; len < MB * 1e6; i++) { const r = row(i); parts.push(r); len += r.length + 1; } writeFileSync(bigFile, `[${parts.join(',')}]`); globalThis.ROWS = parts.length; }
async function suite(label, type, exe, port) {
  const seen = [], bad = [], results = { push: (l) => console.log(`${label}  ${l}`) };
  let server = await start(port, (r) => seen.push(r.url));
  const site = `http://localhost:${port}`, base = site + '/dev', browser = await type.launch({ executablePath: exe, headless: true });
  const step = async (name, f) => { if (!run(name)) return; const t = Date.now(); try { const v = await f(); results.push(`ok   ${name}${v ? `: ${v}` : ''} (${Date.now() - t} ms)`); } catch (e) { bad.push(name); results.push(`FAIL ${name}: ${e.message.split('\n').slice(0, 6).join(' | ')}`); } };
  const open = async (opt = {}) => {
    const c = await browser.newContext({ viewport: { width: 1366, height: 860 }, acceptDownloads: true, ...opt });
    if (type === chromium) await c.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: site });
    const p = await c.newPage(); p.setDefaultTimeout(6000); p.reqs = []; p.errs = [];
    p.on('request', (r) => p.reqs.push(r.url() + ' ' + (r.postData() ?? ''))); p.on('pageerror', (e) => p.errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') p.errs.push(m.text()); });
    return p;
  };
  const text = (p, s) => p.locator(s).innerText();
  const valid = (p) => p.locator('#status', { hasText: 'Valid JSON' }).waitFor();
  const copied = async (p, btn) => { await p.locator(btn, { hasNotText: 'Copied' }).waitFor(); await p.click(btn); await p.locator(btn, { hasText: 'Copied' }).waitFor(); return type === chromium ? p.evaluate(() => navigator.clipboard.readText()) : null; };

  const p = await open();
  await step('JSON: formats, warns about big numbers and repeated keys', async () => {
    await p.goto(base + '/json-formatter'); await p.click('#sample'); await valid(p);
    const t = await text(p, '#tree'); assert.match(t, /12345678901234567890/); assert.match(t, /49\.90/); assert.match(await text(p, '#msg'), /1 number JavaScript would change[\s\S]*1 repeated key/);
    const c = await copied(p, '#copy'); if (c !== null) { assert.match(c, /^\{\n  "order": \{\n    "id": 12345678901234567890,/); assert.equal((c.match(/"email"/g) ?? []).length, 2); }
  });
  await step('JSON: error position, "Go to this place"', async () => {
    await p.fill('#in', '{\n  "a": 1,\n  "b": [1, 2,],\n}'); await p.locator('.bad').waitFor(); assert.match(await text(p, '.bad'), /Extra comma[\s\S]*Line 3, column 13/);
    await p.click('.bad button'); assert.equal(await p.evaluate(() => { const i = document.querySelector('#in'); return i.value.slice(i.selectionStart, i.selectionEnd); }), ',');
    assert.equal(await p.locator('#copy').isDisabled(), true);
  });
  await step('JSON: pasted HTML stays text', async () => {
    await p.fill('#in', '{"<img src=x onerror=alert(1)>":"<script>document.title=1</script>"}'); await valid(p); assert.equal(await p.locator('#tree img, #tree script').count(), 0);
    await p.fill('#in', '{<img src=x>'); await p.locator('.bad').waitFor(); assert.equal(await p.locator('.bad img').count(), 0);
  });
  await step('JSON: keyboard, folding, paths, search, minified', async () => {
    await p.fill('#in', '{"a":{"b c":[1,{"d":"caf\\u00e9"}]},"e":2}'); await valid(p); await p.focus('#tree');
    for (const k of ['ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown']) { await p.keyboard.press(k); await p.waitForTimeout(60); }
    await p.locator('#path', { hasText: "$.a['b c'][1].d" }).waitFor({ timeout: 3000 }).catch(async () => { throw new Error('path is ' + await text(p, '#path')); });
    const v = await copied(p, '#copyvalue'); if (v !== null) assert.equal(v, 'café');
    await p.focus('#tree'); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(80); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(80); assert.match(await text(p, '#tree'), /\{…\}\s*1 key/);
    await p.fill('#find', 'CAFÉ'); await p.locator('#hits', { hasText: '1 of 1' }).waitFor(); assert.match(await text(p, '#tree'), /u00e9/);
    await p.fill('#find', ''); await p.check('input[value=min]'); await p.locator('#mini', { hasText: '{"a":{"b c":[1,{"d":"caf\\u00e9"}]},"e":2}' }).waitFor();
    await p.check('input[value=tree]'); await p.locator('#tree .row').first().waitFor(); await p.check('input[value=text]');
  });
  await step(`JSON: ${MB} MB file`, async () => {
    await p.goto(base + '/json-formatter');
    const t = Date.now(); await p.setInputFiles('#file', bigFile); await p.locator('#status', { hasText: 'Valid JSON' }).filter({ hasText: /[\d,]{8,} values/ }).waitFor({ timeout: 60000 });
    const ready = Date.now() - t, st = await text(p, '#status');
    // Longest gap between animation frames while scrolling, and the last row must be reachable.
    const gap = await p.evaluate(async () => { const b = document.querySelector('#tree'); let last = performance.now(), worst = 0; const all = []; for (let i = 0; i < 90; i++) { b.scrollTop += i < 60 ? 400 : b.scrollHeight / 40; await new Promise(requestAnimationFrame); const n = performance.now(); worst = Math.max(worst, n - last); all.push(n - last); last = n; } all.sort((x, y) => x - y); return `${Math.round(worst)} ms (typical ${Math.round(all[45])})`; });
    await p.focus('#tree'); await p.keyboard.press('End'); await p.waitForTimeout(500);
    const lines = 1 + ROWS * 12 + 1; assert.match(await text(p, '#tree'), new RegExp(`${ROWS - 1}\\.50`));
    await p.keyboard.press('Home'); await p.waitForTimeout(400); assert.match(await text(p, '#tree'), /9007199254740993/);
    let s = Date.now(); await p.fill('#find', `user${ROWS - 1}@`); await p.locator('#hits', { hasText: '1 of 1' }).waitFor(); const search = Date.now() - s - 150;
    s = Date.now(); const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('#download')]); const file = await d.path(); const saved = Date.now() - s;
    const { statSync, readFileSync } = await import('node:fs'); assert.ok(statSync(file).size > MB * 1e6); if (label.includes('Chromium')) { const out = readFileSync(file, 'utf8'); assert.equal(out.split('\n').length, lines); assert.equal(out.replace(/\n */g, '').replace(/": /g, '":'), readFileSync(bigFile, 'utf8')); }
    await p.fill('#find', ''); return `${st}; usable after ${ready} ms, longest frame while scrolling ${gap}, search ${search} ms, format+save ${saved} ms`;
  });
  await step('JSON: 3 MB paste goes to memory, not the text box', async () => {
    await p.goto(base + '/json-formatter'); await p.evaluate(() => { const b = document.createElement('button'); b.id = 'put'; b.onclick = () => navigator.clipboard.writeText('[' + '"abcdefgh",'.repeat(300000) + '1]').then(() => { b.textContent = 'done'; }); b.textContent = 'put'; document.querySelector('main').prepend(b); });
    await p.click('#put'); await p.locator('#put', { hasText: 'done' }).waitFor(); await p.focus('#in'); await p.keyboard.press('Control+v');
    await p.locator('#status', { hasText: '300,002 values' }).waitFor(); assert.equal(await p.locator('#in').isHidden(), true);
  });
  await step('JSON: 100,000 levels deep; indenting is refused with a reason, minified works', async () => {
    await p.click('#clear'); await p.evaluate(() => { const i = document.querySelector('#in'); i.value = '['.repeat(100000) + ']'.repeat(100000); i.dispatchEvent(new Event('input')); });
    await p.locator('#status', { hasText: '100,000 levels' }).waitFor(); await p.click('#copy'); await p.locator('#status', { hasText: 'nested 100,000 levels' }).waitFor();
    await p.check('input[value=min]'); await copied(p, '#copy'); await p.check('input[value=text]');
  });
  await step('JSON: a file that is not UTF-8 is refused', async () => { await p.click('#clear'); await p.setInputFiles('#file', badFile); await p.locator('.bad', { hasText: 'not UTF-8' }).waitFor(); await p.click('#clear'); });
  await step('SQL: formats, checks, explains errors, changes dialect', async () => {
    await p.goto(base + '/sql-formatter'); await p.click('#sample'); await p.locator('#status', { hasText: 'only spacing changed' }).waitFor(); assert.match(await text(p, '#out'), /left join orders/);
    await p.selectOption('#case', 'upper'); await p.locator('#out', { hasText: 'LEFT JOIN orders' }).waitFor();
    await p.fill('#in', "select [a b] from t where x = 'open"); await p.locator('.bad', { hasText: 'Line 1' }).waitFor(); await p.fill('#in', 'select [a b] from t'); await p.selectOption('#lang', 'transactsql'); await p.locator('#out', { hasText: '[a b]' }).waitFor(); await copied(p, '#copy');
  });
  await step('SQL: offers dialects that work, keeps GO on its own line', async () => {
    await p.selectOption('#case', 'preserve'); await p.selectOption('#lang', 'mysql'); await p.fill('#in', "select a from t where b @> c and d ~* 'x'"); await p.locator('.tries button', { hasText: 'PostgreSQL' }).click();
    await p.locator('#out', { hasText: '~*' }).waitFor(); assert.equal(await p.inputValue('#lang'), 'postgresql'); assert.equal(await p.locator('.bad').count(), 0);
    await p.selectOption('#lang', 'transactsql'); await p.fill('#in', 'select 1\ngo\nselect 2\ngo'); await p.locator('#out', { hasText: '2' }).waitFor(); assert.equal(await text(p, '#out'), 'select\n  1\ngo\nselect\n  2\ngo');
  });
  await step('UUID: 100,000 unique, inspector', async () => {
    await p.goto(base + '/uuid-generator'); await p.check('input[value="7"]'); await p.fill('#count', '100000'); const t = Date.now(); await p.click('#make'); await p.locator('#status', { hasText: '100,000 UUIDs, version 7' }).waitFor(); const ms = Date.now() - t;
    const c = await copied(p, '#copy'); if (c !== null) { const a = c.split('\n'); assert.equal(new Set(a).size, 100000); assert.deepEqual([...a].sort(), a); }
    await p.click('#usefirst'); assert.match(await text(p, '#info'), /UUID version 7[\s\S]*Created \(UTC\)/); await p.fill('#id', 'nope'); assert.match(await text(p, '#info'), /not allowed/); return `${ms} ms`;
  });
  await step('Cron: text, errors, zones, clock changes, builder', async () => {
    await p.goto(base + '/cron-expression'); assert.match(await text(p, '#text'), /At 09:00, Monday to Friday/); assert.equal(await p.locator('#runs li').count(), 10);
    await p.fill('#expr', '30 2 8-14 3 *'); await p.selectOption('#zone', 'America/New_York'); await p.locator('#runs .skip').first().waitFor(); assert.match(await text(p, '#msg'), /skips one/);
    await p.fill('#expr', '0 25 * * *'); assert.match(await text(p, '#msg'), /0 to 23/); await p.selectOption('#kind', 'monthly'); assert.equal(await p.inputValue('#expr'), '0 9 1 * *');
    await p.evaluate(() => { Date.now = () => Date.UTC(2026, 2, 8, 5, 50); }); await p.fill('#expr', '*/30 * * * *'); assert.match(await text(p, '#msg'), /simply follows the new time/); assert.equal(await p.locator('#runs .skip').count(), 0); assert.doesNotMatch(await text(p, '#msg'), /Debian/);
    await p.fill('#expr', '30 2 * * *'); assert.match(await text(p, '#msg'), /Debian and Ubuntu cron run such a job soon/); await p.fill('#expr', '*/30 2 * * *'); assert.match(await text(p, '#msg'), /not run later/); assert.equal(await p.locator('#runs .skip').count(), 2);
  });
  await step('JSON: a new document after a selection starts clean', async () => {
    await p.goto(base + '/json-formatter'); await p.fill('#in', '[1,2,3,4,5,6,7,8]'); await valid(p); await p.locator('#tree .row').nth(7).click(); await p.locator('#path', { hasText: '$[6]' }).waitFor();
    await p.fill('#in', '{"z":1}'); await p.locator('#status', { hasText: '2 values' }).waitFor(); await p.waitForTimeout(150); assert.match(await text(p, '#path'), /Select a line/); assert.match(await text(p, '#tree'), /"z": 1/);
    await p.focus('#tree'); await p.keyboard.press('ArrowDown'); await p.locator('#path', { hasText: '$' }).waitFor();
    await p.fill('#in', '{"a":[1,2,3]}'); await valid(p); await p.waitForTimeout(150); await p.focus('#in'); for (let i = 0; i < 25 && !(await p.evaluate(() => document.activeElement.id === 'tree')); i++) await p.keyboard.press('Tab');
    const here = () => p.evaluate(() => { const e = document.getElementById(document.querySelector('#tree').getAttribute('aria-activedescendant')); return e && [e.getAttribute('aria-level'), e.getAttribute('aria-posinset'), e.getAttribute('aria-setsize')].join(); });
    await p.waitForTimeout(150); assert.equal(await here(), '1,,1'); for (let i = 0; i < 3; i++) { await p.keyboard.press('ArrowDown'); await p.waitForTimeout(100); } assert.equal(await here(), '3,2,3');
    // A search leaves Minified, so an edit must not start one there.
    await p.fill('#find', 'a'); await p.locator('#hits', { hasText: '1 of' }).waitFor(); await p.check('input[name=view][value=min]'); await p.fill('#in', '{"a":[1,2,3,4]}'); await p.locator('#mini', { hasText: '3,4' }).waitFor(); await p.waitForTimeout(200); assert.ok(await p.isChecked('input[name=view][value=min]')); await p.check('input[name=view][value=text]'); await p.locator('#hits', { hasText: '1 of 1' }).waitFor();
  });
  await step('JSON: sort keys and JSON Lines', async () => {
    await p.goto(base + '/json-formatter'); await p.fill('#in', '{"b":1.0,"a":2}'); await valid(p); await p.check('#sort'); await p.waitForFunction(() => /"a": 2,[\s\S]*"b": 1\.0/.test(document.querySelector('#tree').innerText)); await p.uncheck('#sort'); await p.waitForFunction(() => /"b": 1\.0,[\s\S]*"a": 2/.test(document.querySelector('#tree').innerText));
    await p.fill('#in', '{"n":1}\n{"n":2}\n'); await p.locator('.bad button', { hasText: 'JSON Lines' }).click(); await valid(p); assert.match(await text(p, '#msg'), /2 values are shown/); assert.equal(await p.inputValue('#in'), '{"n":1}\n{"n":2}\n');
    await p.fill('#in', '{"n":[1,2]}'); await p.locator('#status', { hasText: '4 values' }).waitFor(); assert.doesNotMatch(await text(p, '#msg'), /JSON Lines/); assert.doesNotMatch(await text(p, '#tree'), /^\s*\[/); await p.fill('#in', '{"m":"a\nb"}'); await p.locator('.bad', { hasText: 'Line 1' }).waitFor();
  });
  await step('Time: detects units, zones, dates back to numbers', async () => {
    await p.goto(base + '/epoch-converter'); await p.fill('#expr', '1700000000123456789'); await p.selectOption('#zone', 'Asia/Kathmandu'); const t = await text(p, '#rows'); assert.match(t, /2023-11-14T22:13:20\.123456789Z/); assert.match(t, /2023-11-15T03:58:20\.123456789\+05:45/); assert.match(t, /1700000000123\b/);
    await p.selectOption('#zone', 'America/New_York'); await p.fill('#expr', '2027-03-14 02:30'); assert.match(await text(p, '#msg'), /does not exist there/); await p.fill('#expr', '2027-07-01 00:00'); assert.match(await text(p, '#rows'), /1814414400\b/); await p.click('#now'); assert.match(await text(p, '#text'), /now|second/);
  });
  await step('Base64: text, errors, file, swap', async () => {
    await p.goto(base + '/base64'); await p.fill('#in', 'গ😀'); await p.locator('#out', { hasText: '4KaX8J+YgA==' }).waitFor(); await p.check('#url'); await p.locator('#out', { hasText: '4KaX8J-YgA==' }).waitFor(); await copied(p, '#copy'); await p.click('#swap'); await p.locator('#out', { hasText: 'গ😀' }).waitFor();
    await p.fill('#in', 'aGVs*G8='); await p.locator('.bad', { hasText: 'Character 5' }).waitFor(); await p.fill('#in', 'iVBORw0KGgoA'); await p.locator('#status', { hasText: 'PNG image' }).waitFor(); const [d] = await Promise.all([p.waitForEvent('download'), p.click('#download')]); assert.equal(d.suggestedFilename(), 'decoded.png');
    await p.check('input[value=encode]'); await p.setInputFiles('#file', badFile); await p.locator('#out', { hasText: 'IukiCg'.slice(0, 3) }).waitFor(); await p.click('#clear'); assert.equal(await text(p, '#out'), '');
  });
  await step('URL: encode, decode, table, bad percent sign', async () => {
    await p.goto(base + '/url-encoder'); await p.fill('#in', 'a b&c'); assert.equal(await text(p, '#out'), 'a%20b%26c'); await p.selectOption('#mode', 'form'); assert.equal(await text(p, '#out'), 'a+b%26c'); await p.check('input[value=decode]'); await p.fill('#in', 'https://x.y/?q=a%20b&r=1%2B1'); assert.match(await text(p, '#params'), /q\s+a b\s+r\s+1\+1/);
    await p.fill('#in', '50% off'); await p.locator('.bad', { hasText: 'Character 3' }).waitFor();
  });
  await step('Compare: text, JSON, folding, patch', async () => {
    await p.goto(base + '/compare'); await p.click('#sample'); await p.locator('#status', { hasText: '2 removed, 3 added' }).waitFor({ timeout: 4000 }).catch(async () => { throw new Error(await text(p, '#status')); }); assert.match(await text(p, '#diff'), /9007199254740993[\s\S]*9007199254740992/);
    await p.fill('#left', '{"a":1,"b":[1,2]}'); await p.fill('#right', '{ "b": [1, 2], "a": 1 }'); await p.locator('#status', { hasText: 'Same data' }).waitFor(); await p.check('#nocase'); await p.locator('#status', { hasText: 'with these options' }).waitFor(); await p.uncheck('#nocase'); await p.fill('#right', '{"a":1,}'); await p.locator('.bad', { hasText: 'second text is not valid JSON' }).waitFor();
    await p.check('input[value=text]'); const a = Array.from({ length: 3000 }, (_, i) => 'line ' + i), b = [...a]; b[1500] = 'changed'; const put = (side, t) => p.setInputFiles('#file-' + side, { name: side + '.txt', mimeType: 'text/plain', buffer: Buffer.from(t) }); await put('left', a.join('\n')); await put('right', b.join('\n')); await p.locator('#status', { hasText: '1 removed, 1 added' }).waitFor(); await p.locator('.skipped').nth(1).waitFor(); assert.equal(await p.locator('.skipped').count(), 2);
    const c = await copied(p, '#copy'); if (c !== null) assert.match(c, /@@ -1498,7 \+1498,7 @@/); await p.locator('.skipped button').first().click(); await p.locator('#diff .row', { hasText: 'line 0' }).first().waitFor(); await p.click('#next'); await p.locator('.row.here', { hasText: 'line 1500' }).waitFor();
    // Showing everything must reach the last line, and going back must fold again.
    await p.check('#full'); await p.waitForFunction(() => !document.querySelector('.skipped')); await p.evaluate(() => { const d = document.querySelector('#diff'); d.scrollTop = d.scrollHeight; }); await p.locator('#diff .row', { hasText: 'line 2999' }).waitFor(); await p.uncheck('#full'); await p.locator('.skipped').first().waitFor();
    await put('left', 'a\r\nb\r\n'); await put('right', 'a\nb\n'); await p.locator('#msg', { hasText: 'CR LF' }).waitFor(); await p.fill('#right', 'a\nb'); await p.locator('#msg', { hasText: 'ends with a line break' }).waitFor(); assert.doesNotMatch(await text(p, '#msg'), /CR LF/);
    await put('left', '\ufeffx'); await put('right', 'x'); await p.locator('#msg', { hasText: 'byte order mark' }).waitFor(); await put('left', 'x\r\ny\nz\n'); await put('right', 'x\ny\r\nz\n'); await p.locator('#msg', { hasText: 'mix different kinds' }).waitFor();
    await put('left', 'a\nb\n'); await put('right', 'a\nc\n'); await p.locator('#status', { hasText: '1 removed, 1 added' }).waitFor(); const named = await copied(p, '#copy'); if (named !== null) assert.match(named, /^--- a\/left\.txt\n\+\+\+ b\/left\.txt\n/);
  });
  await step('Compare: two files of 5 MB stay quick and out of the text boxes', async () => {
    await p.goto(base + '/compare'); const a = Array.from({ length: 260000 }, (_, i) => `row ${i} some text`), put = (side, t) => p.setInputFiles('#file-' + side, { name: side + '.txt', mimeType: 'text/plain', buffer: Buffer.from(t) }), left = a.join('\n'); a[200000] = 'changed'; const t = Date.now();
    await put('left', left); await put('right', a.join('\n')); await p.locator('#status', { hasText: '1 removed, 1 added' }).waitFor({ timeout: 20000 }); const ms = Date.now() - t;
    assert.equal(await p.inputValue('#left'), ''); await p.click('#swap'); await p.locator('#diff .row.del', { hasText: 'changed' }).waitFor({ timeout: 20000 }); await p.click('#clear'); assert.equal(await p.evaluate(() => document.querySelector('#left').readOnly), false); await p.fill('#left', 'a'); await p.fill('#right', 'b'); await p.locator('#status', { hasText: '1 removed, 1 added' }).waitFor(); return `${(left.length / 1e6).toFixed(1)} MB each: ${ms} ms`;
  });
  // p.fill() types in a way that is extremely slow for thousands of lines, so long texts are pasted for real.
  await step('Compare: a real paste of 20,000 lines', async () => {
    await p.goto(base + '/compare'); await p.evaluate(() => { const b = document.createElement('button'); b.id = 'put'; b.textContent = 'put'; b.onclick = () => navigator.clipboard.writeText(Array.from({ length: 20000 }, (_, i) => 'line ' + i).join('\n')).then(() => { b.textContent = 'done'; }); document.querySelector('main').prepend(b); });
    await p.click('#put'); await p.locator('#put', { hasText: 'done' }).waitFor(); const t = Date.now(); for (const s of ['#left', '#right']) { await p.focus(s); await p.keyboard.press('Control+v'); }
    await p.locator('#status', { hasText: 'No differences' }).waitFor(); return `${Date.now() - t} ms for both sides`;
  });
  await step('Regex: matches, groups, replace, notes, errors', async () => {
    await p.goto(base + '/regex-tester'); await p.click('#sample'); await p.locator('#status', { hasText: '2 matches' }).waitFor(); await p.locator('#found mark', { hasText: '2026-12-25 09:30' }).waitFor(); assert.equal(await p.locator('#found mark').count(), 2);
    await p.click('#next'); await p.click('#next'); await p.locator('#found mark.here', { hasText: '2026-12-29' }).waitFor();
    await p.check('input[value=list]'); await p.locator('#found .row', { hasText: /month\s*12/ }).first().waitFor(); await p.locator('#found .row', { hasText: 'not used in this match' }).waitFor(); const c = await copied(p, '#copy'); if (c !== null) assert.equal(c, '2026-12-25 09:30\n2026-12-29');
    await p.check('input[value=replace]'); await p.locator('#out', { hasText: 'placed on 25/12/2026.' }).waitFor(); await p.fill('#by', '<b>$&</b>\\n'); const r = await copied(p, '#copy'); if (r !== null) assert.match(r, /on <b>2026-12-25 09:30<\/b>\n\./); assert.equal(await p.locator('#out b').count(), 0);
    await p.check('input[value=lines]'); await p.fill('#expr', '(a'); await p.locator('.bad', { hasText: 'not valid' }).waitFor(); await p.fill('#expr', '\\AOrder'); await p.locator('.note', { hasText: 'read as plain letters' }).waitFor(); await p.fill('#expr', 'ORDER'); await p.locator('#status', { hasText: 'No match' }).waitFor(); await p.check('#f-i'); await p.locator('#status', { hasText: '1 match' }).waitFor();
  });
  await step('Regex: a runaway pattern is stopped and the page keeps working', async () => {
    await p.fill('#in', 'a'.repeat(40) + '!'); await p.fill('#expr', '(a+)+$'); const t = Date.now(); await p.locator('.bad', { hasText: 'Stopped after 3 seconds' }).waitFor(); const ms = Date.now() - t; await p.fill('#expr', 'a+'); await p.locator('#status', { hasText: '1 match' }).waitFor(); return `${ms} ms`;
  });
  await step('Regex: a pattern pasted from code brings its flags', async () => {
    await p.click('#clear'); await p.fill('#in', '/x+/i'); await p.focus('#in'); await p.keyboard.press('Control+a'); await p.keyboard.press('Control+x'); await p.focus('#expr'); await p.keyboard.press('Control+v'); await p.waitForFunction(() => document.querySelector('#expr').value === 'x+'); assert.equal(await p.isChecked('#f-i'), true); assert.equal(await p.isChecked('#f-g'), false);
  });
  await step('Regex: Next shows a match far along a long line', async () => {
    await p.goto(base + '/regex-tester'); await p.fill('#expr', 'needle'); await p.fill('#in', 'needle ' + 'a'.repeat(700) + ' needle ' + 'b'.repeat(6000) + ' needle'); await p.locator('#status', { hasText: '3 matches' }).waitFor();
    for (const n of [1, 2, 3]) { await p.click('#next'); await p.locator('#status', { hasText: `Match ${n} of 3` }).waitFor(); await p.waitForFunction(() => { const m = document.querySelector('#found mark.here')?.getBoundingClientRect(), b = document.querySelector('#found').getBoundingClientRect(); return m && m.left >= b.left && m.right <= b.right; }); }
  });
  await step('Compare: opening hidden lines keeps the place', async () => {
    await p.goto(base + '/compare'); const a = Array.from({ length: 120 }, (_, i) => 'line' + i), b = a.map((x, i) => (i === 50 || i === 100 ? x + '!' : x)); await p.fill('#left', a.join('\n')); await p.fill('#right', b.join('\n')); await p.locator('#status', { hasText: '2 removed' }).waitFor();
    await p.click('#next'); await p.locator('.row.here', { hasText: 'line50' }).waitFor(); await p.locator('.skipped button').first().click(); await p.click('#next'); await p.locator('.row.here', { hasText: 'line100' }).waitFor();
  });
  await step('SQL: Copy right after typing gives the new result', async () => {
    await p.goto(base + '/sql-formatter'); await p.fill('#in', 'select old'); await p.locator('#out', { hasText: 'old' }).waitFor(); await p.fill('#in', 'select fresh'); const c = await copied(p, '#copy'); if (c !== null) assert.match(c, /fresh/); assert.match(await text(p, '#out'), /fresh/);
    await p.goto(base + '/json-formatter'); await p.fill('#in', '["old"]'); await valid(p); await p.fill('#in', '["fresh"]'); const j = await copied(p, '#copy'); if (j !== null) assert.match(j, /fresh/);
  });
  await step('JWT: reads, checks a signature, notices a wrong key', async () => {
    await p.goto(base + '/jwt-decoder'); await p.click('#sample'); await p.locator('#result.good').waitFor(); assert.match(await text(p, '#body'), /John Doe/); await p.fill('#key', 'your-256-bit-secret\n'); await p.locator('#result.good', { hasText: 'without the spaces or line breaks' }).waitFor(); await p.fill('#key', 'x\n'); await p.locator('#result.bad', { hasText: 'at one end' }).waitFor(); await p.fill('#key', 'wrong'); await p.locator('#result.bad', { hasText: 'does not match' }).waitFor(); await p.fill('#in', 'a.b'); await p.locator('#msg .bad', { hasText: 'has 2' }).waitFor(); assert.equal(await p.locator('#decoded').isHidden(), true);
  });
  await step('Privacy: a pasted secret is in no request, storage or address', async () => {
    const c = p.context(); p.reqs.length = 0; const before = seen.length;
    await p.goto(base + '/json-formatter'); await p.waitForTimeout(300); const loaded = p.reqs.length;
    await p.fill('#in', JSON.stringify({ key: SECRET })); await valid(p); await p.click('#copy'); await p.fill('#in', `{"key":"${SECRET}",}`); await p.locator('.bad').waitFor(); await p.fill('#in', JSON.stringify([SECRET])); await valid(p);
    const during = p.reqs.slice(loaded).filter((u) => !u.startsWith('blob:'));
    await p.goto(base + '/sql-formatter'); await p.fill('#in', `select '${SECRET}'`); await p.locator('#out', { hasText: SECRET }).waitFor(); await p.goto(base + '/uuid-generator'); await p.fill('#id', SECRET); await p.goto(base + '/cron-expression'); await p.fill('#expr', SECRET);
    await p.goto(base + '/base64'); await p.fill('#in', SECRET); await p.goto(base + '/url-encoder'); await p.fill('#in', SECRET); await p.goto(base + '/epoch-converter'); await p.fill('#expr', SECRET); await p.goto(base + '/compare'); await p.fill('#left', SECRET); await p.fill('#right', SECRET + '2'); await p.locator('#status', { hasText: '1 removed' }).waitFor(); await p.goto(base + '/regex-tester'); await p.fill('#expr', SECRET); await p.fill('#in', 'x ' + SECRET); await p.locator('#status', { hasText: '1 match' }).waitFor(); await p.goto(base + '/jwt-decoder'); await p.click('#sample'); await p.fill('#key', SECRET); await p.locator('#result.bad').waitFor();
    assert.equal(p.reqs.concat(seen).filter((u) => u.includes('UNUPLOAD_CANARY')).length, 0); assert.ok(p.reqs.every((u) => u.startsWith(site) || u.startsWith('blob:')), 'other origin');
    const stored = await p.evaluate(async () => { let s = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.cookie + location.href; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) s += r.url; return s + (indexedDB.databases ? JSON.stringify(await indexedDB.databases()) : ''); });
    assert.ok(!stored.includes('CANARY')); assert.equal((await c.cookies()).length, 0);
    const js = during.filter((u) => !/\/assets\/json\.worker-/.test(u)); assert.deepEqual(js, []); return `${p.reqs.length} page requests and ${seen.length - before} server requests checked; while using the JSON tool: ${during.length ? 'only its own worker file' : 'none'}`;
  });
  await step('Privacy: the browser blocks fetch, sockets, beacons and images to other sites', async () => {
    const r = await p.evaluate(async () => { const o = {}; o.fetch = await fetch('https://example.com').then(() => 'sent', () => 'blocked'); o.same = await fetch('/favicon.svg').then(() => 'sent', () => 'blocked'); let v = 0; document.addEventListener('securitypolicyviolation', () => v++); try { new WebSocket('wss://example.com'); } catch { v++; } navigator.sendBeacon('https://example.com', 'x'); new Image().src = 'https://example.com/x.png'; await new Promise((ok) => setTimeout(ok, 400)); o.v = v; return o; });
    assert.equal(r.fetch, 'blocked'); assert.equal(r.same, 'blocked'); assert.ok(r.v >= 3, 'violations ' + r.v);
  });
  await step('Privacy: the workers cannot send anything either', async () => {
    // A worker follows the policy sent with its own file, not the page's.
    for (const [u, field, value] of [['/json-formatter', '#in', '[1]'], ['/sql-formatter', '#in', 'select 1'], ['/regex-tester', '#in', 'abc'], ['/compare', '#right', 'b']]) {
      await p.goto(base + u); const started = p.waitForEvent('worker'); if (u === '/regex-tester') await p.fill('#expr', 'b'); if (u === '/compare') await p.fill('#left', 'a'); await p.fill(field, value); const w = await started;
      assert.match(w.url(), /\/dev\/assets\//); const r = await w.evaluate(async (own) => Promise.all(['https://example.com', own].map((x) => fetch(x).then(() => 'sent', () => 'blocked'))), site + '/favicon.svg'); assert.deepEqual(r, ['blocked', 'blocked'], u);
    }
  });
  p.errs = [];
  await step('Offline: every page and tool works with the server stopped', async () => {
    await p.goto(base + '/'); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await new Promise((ok) => { server.closeAllConnections(); server.close(ok); });
    for (const u of ['/', '/privacy', '/about', '/licences', '/uuid-generator', '/base64', '/url-encoder', '/jwt-decoder', '/epoch-converter', '/compare', '/regex-tester', '/cron-expression']) { await p.goto(base + u); assert.ok(await p.locator('h1').isVisible()); }
    assert.equal(await p.locator('#runs li').count(), 10); await p.goto(base + '/sql-formatter'); await p.fill('#in', 'select 1'); await p.locator('#out', { hasText: 'select' }).waitFor(); await p.goto(base + '/regex-tester'); await p.click('#sample'); await p.locator('#status', { hasText: '2 matches' }).waitFor(); await p.goto(base + '/compare'); await p.click('#sample'); await p.locator('#status', { hasText: '2 removed' }).waitFor();
    await p.goto(base + '/json-formatter'); await p.reload(); await p.fill('#in', '[1]'); await valid(p); server = await start(port, (r) => seen.push(r.url));
  });
  await step('No errors in the console during offline use', async () => { const e = p.errs.filter((x) => !/sw\.js|service.?worker/i.test(x)); assert.deepEqual(e, []); });
  await step('Theme choice is kept; About page can remove the offline copy', async () => {
    await p.goto(base + '/about'); await p.selectOption('#theme', 'dark'); await p.reload(); assert.equal(await p.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'dark'); await p.click('#update'); await p.locator('#offline-status', { hasText: 'newest' }).waitFor();
    await p.click('#remove'); await p.locator('#offline-status', { hasText: 'Removed' }).waitFor(); assert.equal(await p.evaluate(async () => (await caches.keys()).length), 0);
  });
  await p.context().close();

  // Layout, contrast and labels on every page: phone and desktop, light and dark.
  const PAGES = ['/', '/json-formatter', '/sql-formatter', '/uuid-generator', '/cron-expression', '/epoch-converter', '/base64', '/url-encoder', '/jwt-decoder', '/regex-tester', '/compare', '/privacy', '/about', '/licences', '/nothing-here'];
  // The same pages while they show an error: [page, field, text that is wrong].
  const WRONG = [['/json-formatter', '#in', '{"a": 1,}'], ['/sql-formatter', '#in', 'select #a from t'], ['/cron-expression', '#expr', '99 * * * *'], ['/epoch-converter', '#expr', 'not a time'], ['/jwt-decoder', '#in', 'a.b'], ['/base64', '#in', '\u0000'], ['/regex-tester', '#expr', '(a'], ['/uuid-generator', '#id', 'xyz']];
  for (const [w, h] of [[360, 740], [768, 1024], [1366, 860]]) for (const colorScheme of ['light', 'dark']) await step(`Layout and contrast ${w}px ${colorScheme}`, async () => {
    const q = await open({ viewport: { width: w, height: h }, colorScheme, serviceWorkers: 'block' }), issues = [];
    for (const [u, field, wrong] of [...PAGES.map((x) => [x]), ...WRONG]) {
      await q.goto(base + u); if (field) { await q.fill(field, wrong); await q.waitForTimeout(900); if (u === '/sql-formatter') await q.locator('.tries').waitFor(); }
      else if (await q.locator('#sample').count()) { await q.click('#sample'); await q.waitForTimeout(500); }
      if (shots) await q.screenshot({ path: join(shots, `${label.split(' ')[0]}-${w}-${colorScheme}-${u.slice(1) || 'home'}${field ? '-wrong' : ''}.png`), fullPage: w < 500 });
      issues.push(...(await q.evaluate(() => {
        const out = [], cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        const rgb = (c, under) => { cv.fillStyle = under; cv.fillRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3); };
        const lum = (c) => { const [r, g, b] = c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const back = (e) => { const s = []; for (; e; e = e.parentElement) s.push(getComputedStyle(e).backgroundColor); return s.reverse().reduce((a, c) => `rgb(${rgb(c, a)})`, '#fff'); };
        if (document.documentElement.scrollWidth > innerWidth) out.push('page scrolls sideways');
        for (const e of document.querySelectorAll('.excerpt')) if (e.offsetHeight > 70) out.push('tall excerpt ' + e.offsetHeight);
        if (document.querySelectorAll('h1').length !== 1) out.push('h1 count');
        for (const e of document.querySelectorAll('input,select,textarea')) if (!e.hidden && !e.labels?.length && !e.getAttribute('aria-label')) out.push('no label: ' + (e.id || e.outerHTML.slice(0, 60)));
        for (const e of document.querySelectorAll('body *')) {
          if (![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || !e.offsetParent || e.disabled || e.closest('.sr,.skip,option')) continue;
          const s = getComputedStyle(e), b = back(e), x = lum(rgb(s.color, b)), y = lum(rgb(b, b)), c = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
          if (c < 4.5) out.push(`contrast ${c.toFixed(2)}: ${e.className || e.tagName} "${e.textContent.slice(0, 30)}"`);
        }
        return out;
      })).map((x) => u + ' ' + x));
      issues.push(...q.errs.filter((e) => !/404/.test(e)).map((e) => u + ' ' + e)); q.errs.length = 0;
    }
    await q.context().close(); assert.deepEqual([...new Set(issues)], []);
  });
  const ver = browser.version(); await browser.close(); server.closeAllConnections(); server.close();
  console.log(`${label} ${ver}: ${bad.length ? bad.length + ' failed' : 'all passed'}`);
  return bad.length;
}

const jobs = [];
if (process.env.CHROME) jobs.push(['Chromium', chromium, process.env.CHROME, Number(process.env.PORT ?? 4191)]);
if (process.env.FIREFOX) jobs.push(['Firefox', firefox, process.env.FIREFOX, Number(process.env.PORT ?? 4192)]);
if (!jobs.length) { console.error('Set CHROME and/or FIREFOX to a browser program. See README.'); process.exit(2); }
let failed = 0;
for (const j of jobs) failed += await suite(...j);
rmSync(tmp, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
