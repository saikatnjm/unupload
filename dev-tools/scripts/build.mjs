// Builds the developer tools into dist/dev/ (after astro build) and fails if a page is over its size budget.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

// Budgets in gzipped bytes. "page" is everything a page loads up front: HTML, CSS and JavaScript.
const BUDGET = { page: 25_000, 'json worker': 10_000, 'sql worker': 100_000, 'compare worker': 10_000, 'regex worker': 5_000, 'all offline files': 180_000 };

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const DIST = '../dist', OUT = DIST + '/dev';
if (!existsSync(DIST + '/index.html')) throw new Error('Run astro build first: the developer tools are added to its result.');
const T0 = Date.now(), gz = (b) => gzipSync(b, { level: 9 }).length, esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT + '/assets', { recursive: true });

const absWorkingDir = process.cwd(), common = { absWorkingDir, bundle: true, minify: true, format: 'esm', target: ['chrome123', 'firefox120', 'safari17.5'], metafile: true, logLevel: 'error', legalComments: 'none', charset: 'utf8' };
const url = (r, name) => '/' + Object.entries(r.metafile.outputs).find(([, o]) => o.entryPoint?.endsWith(name))[0].replace(/^\.\.\/dist\//, '');
const bundled = new Set(); // npm packages that really end up in the site
const note = (r) => Object.values(r.metafile.outputs).forEach((o) => Object.entries(o.inputs).forEach(([f, i]) => { const m = /node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(f); if (m && i.bytesInOutput) bundled.add(m[1]); }));

const css = await build({ ...common, entryPoints: ['src/styles/main.css'], outdir: OUT + '/assets', entryNames: '[name]-[hash]' });
const workers = await build({ ...common, entryPoints: ['src/client/json.worker.ts', 'src/client/sql.worker.ts', 'src/client/diff.worker.ts', 'src/client/regex.worker.ts'], outdir: OUT + '/assets', entryNames: '[name]-[hash]' });
const jw = url(workers, 'json.worker.ts'), sw = url(workers, 'sql.worker.ts'), dw = url(workers, 'diff.worker.ts'), rw = url(workers, 'regex.worker.ts');
const tools = ['json', 'sql', 'uuid', 'cron', 'time', 'base64', 'url', 'jwt', 'regex', 'diff'];
const client = await build({ ...common, splitting: true, entryPoints: ['shell', ...tools].map((t) => `src/client/${t}.ts`), outdir: OUT + '/assets', entryNames: '[name]-[hash]', chunkNames: 'shared-[hash]', define: { JSON_WORKER: JSON.stringify(jw), SQL_WORKER: JSON.stringify(sw), DIFF_WORKER: JSON.stringify(dw), REGEX_WORKER: JSON.stringify(rw) } });
[workers, client].forEach(note);

// Licences: only permissive ones may be bundled.
const OK = /^(MIT|ISC|BSD-[23]-Clause|Apache-2\.0|0BSD|BlueOak-1\.0\.0)$/;
let licenceHtml = '';
for (const p of [...bundled].sort()) {
  const dir = `../node_modules/${p}/`, pkg = JSON.parse(readFileSync(dir + 'package.json', 'utf8')), file = readdirSync(dir).find((f) => /^licen[cs]e/i.test(f));
  if (!OK.test(pkg.license)) throw new Error(`${p} has licence ${pkg.license}, which is not on the permissive list`);
  if (!file) throw new Error(`${p} has no licence file`);
  licenceHtml += `<h2>${p} ${pkg.version} (${pkg.license})</h2><pre class="lic">${esc(readFileSync(dir + file, 'utf8').trim())}</pre>`;
}

// Pages
await build({ absWorkingDir, entryPoints: ['src/pages/index.ts'], bundle: true, format: 'esm', platform: 'node', outfile: '.test-build/pages.mjs', logLevel: 'error' });
const { pages, html, THEME_BOOT, DEV_PATHS } = await import(`../.test-build/pages.mjs?${T0}`);
const sha = createHash('sha256').update(THEME_BOOT).digest('base64');
// connect-src 'none': no script on a page may open a connection. Everything else: this site's own files only.
const csp = (connect) => `default-src 'none'; script-src 'self' 'sha256-${sha}'; style-src 'self'; img-src 'self'; manifest-src 'self'; worker-src 'self'; connect-src ${connect}; base-uri 'none'; form-action 'none'`;
const files = [], rows = [];
let over = false;
const limit = (label, bytes, max) => { const bad = bytes > max; over ||= bad; rows.push(`${bad ? 'OVER' : '  ok'}  ${label.padEnd(24)} ${(bytes / 1000).toFixed(1).padStart(6)} KB of ${max / 1000}`); };
const closure = (u, seen = new Set()) => { if (!seen.has(u)) { seen.add(u); client.metafile.outputs[DIST + u].imports.forEach((i) => i.kind === 'import-statement' && closure('/' + i.path.replace(/^\.\.\/dist\//, ''), seen)); } return seen; };
const size = (u) => gz(readFileSync(DIST + u)), cssUrl = url(css, 'main.css'), shell = url(client, 'shell.ts');
for (const p of pages(licenceHtml)) {
  const script = p.script ? url(client, `client/${p.script}.ts`) : '', out = html(p, { css: cssUrl, shell, script, csp: csp("'none'") });
  writeFileSync(`${DIST}${p.path === '/dev/' ? '/dev/index' : p.path}.html`, out);
  if (p.path !== '/dev/404') files.push(p.path); // the host shows dev/404.html for unknown addresses under /dev/
  const js = closure(shell); if (script) closure(script, js);
  limit(p.path, gz(out) + size(cssUrl) + [...js].reduce((a, u) => a + size(u), 0), BUDGET.page);
}
if (files.join() !== DEV_PATHS.join()) throw new Error('DEV_PATHS in src/tools.ts does not match the pages, so the sitemap would be wrong.');
files.push('/favicon.svg', '/manifest.webmanifest', '/signature.js', ...readdirSync(OUT + '/assets').map((f) => '/dev/assets/' + f));
const disk = (f) => DIST + (f === '/dev/' ? '/dev/index.html' : existsSync(DIST + f + '.html') ? f + '.html' : f);
const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(disk(f)));
await build({ ...common, format: 'iife', entryPoints: ['src/sw.ts'], outfile: OUT + '/sw.js', define: { VERSION: JSON.stringify(hash.digest('hex').slice(0, 12)), FILES: JSON.stringify(files) } });

// Read by Cloudflare Pages and Netlify, and by scripts/serve.mjs. The service worker may fetch this site's files, so it gets its own policy.
const headers = (c) => `  Content-Security-Policy: ${csp(c)}; frame-ancestors 'none'\n`;
// Added to the rules of the whole site (public/_headers). "!" takes back a header that an earlier rule set.
writeFileSync(DIST + '/_headers', `${readFileSync('../public/_headers', 'utf8').trimEnd()}\n\n/dev/*\n${headers("'none'")}  ! Referrer-Policy\n  Referrer-Policy: no-referrer\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n\n/dev/sw.js\n  ! Content-Security-Policy\n${headers("'self'")}  Cache-Control: no-cache\n\n/dev/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n`);

limit('json worker', size(jw), BUDGET['json worker']);
limit('sql worker', size(sw), BUDGET['sql worker']);
limit('compare worker', size(dw), BUDGET['compare worker']);
limit('regex worker', size(rw), BUDGET['regex worker']);
limit('all offline files', files.reduce((a, f) => a + gz(readFileSync(disk(f))), 0) + gz(readFileSync(OUT + '/sw.js')), BUDGET['all offline files']);
console.log(`Size budget (gzipped)\n${rows.join('\n')}\nBuilt in ${Date.now() - T0} ms. Bundled packages: ${[...bundled].join(', ') || 'none'}`);
if (over) { console.error('Over budget.'); process.exit(1); }
