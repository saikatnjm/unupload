// Fails the build if a page gets heavy. Budgets are gzipped bytes loaded before the user clicks anything.
// Workers and AI models load only on demand, so they're reported but not counted.
import { readFileSync, readdirSync, statSync, rmSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST = 'dist', HTML_BUDGET = 25_000, JS_BUDGET = 40_000;
const gz = (b) => gzipSync(b, { level: 9 }).length;
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));

function jsClosure(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(/(?:import|export)\s*(?:[^'"()]*?from\s*)?["'](\.{1,2}\/[^"']+\.js)["']/g)) jsClosure(join(dirname(file), m[1]), seen);
  return seen;
}

let fail = false;
// Cloudflare Pages rejects files over 25 MiB. The ONNX runtime wasm Vite copies in is fetched from a CDN instead.
for (const f of walk(DIST)) {
  if (/ort-wasm.*\.wasm$/.test(f)) { rmSync(f); continue; }
  if (statSync(f).size > 25 * 1024 * 1024) { console.error(`File over 25 MiB: ${f}`); fail = true; }
}
const rows = [];
for (const f of walk(DIST).filter((f) => f.endsWith('.html'))) {
  const html = readFileSync(f);
  const js = new Set();
  for (const m of html.toString().matchAll(/<script[^>]+src="(\/_astro\/[^"]+\.js)"/g)) jsClosure(join(DIST, m[1]), js);
  const jsGz = [...js].reduce((a, p) => a + gz(readFileSync(p)), 0);
  const htmlGz = gz(html);
  const bad = htmlGz > HTML_BUDGET || jsGz > JS_BUDGET;
  fail ||= bad;
  rows.push(`${bad ? 'OVER' : ' ok '}  ${relative(DIST, f).padEnd(34)} html+css ${(htmlGz / 1000).toFixed(1).padStart(5)} KB   js ${(jsGz / 1000).toFixed(1).padStart(5)} KB`);
}
const workers = walk(join(DIST, '_astro')).filter((f) => /worker/.test(f));
console.log('\nPage budget (gzipped):\n' + rows.join('\n'));
for (const w of workers) console.log(`  lazy  ${relative(DIST, w).padEnd(34)} ${(gz(readFileSync(w)) / 1000).toFixed(0)} KB gz (loads on click)`);
if (fail) { console.error(`\nBudget exceeded: html+css ≤ ${HTML_BUDGET / 1000} KB, js ≤ ${JS_BUDGET / 1000} KB gzipped.`); process.exit(1); }
