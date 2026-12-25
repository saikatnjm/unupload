// A small local server for the built site in dist/. It sends the same headers as the real host, so the privacy policy is active here too.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = fileURLToPath(new URL('../../dist/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' };
export function start(port = 4321, log = () => {}, dist = DIST) {
  const rules = [];
  for (const l of readFileSync(join(dist, '_headers'), 'utf8').split('\n')) {
    if (l.startsWith('/')) rules.push({ path: l.trim(), set: [], drop: [] });
    else if (l.startsWith('  ! ')) rules.at(-1).drop.push(l.slice(4).trim());
    else if (l.trim()) { const i = l.indexOf(':'); rules.at(-1).set.push([l.slice(0, i).trim(), l.slice(i + 1).trim()]); }
  }
  const server = createServer((req, res) => {
    log(req);
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replaceAll('\\', '/');
    const h = {};
    for (const r of rules) if (r.path.endsWith('*') ? path.startsWith(r.path.slice(0, -1)) : path === r.path) { r.drop.forEach((d) => delete h[d]); r.set.forEach(([k, v]) => { h[k] = v; }); }
    let file = join(dist, path.endsWith('/') ? path + 'index.html' : path), code = 200;
    if (path === '/_headers' || path.includes('..')) file = '';
    else if (!existsSync(file) || statSync(file).isDirectory()) file += '.html';
    if (!file || !existsSync(file)) { file = path.startsWith('/dev/') ? join(dist, 'dev/404.html') : join(dist, '404.html'); code = 404; }
    res.writeHead(code, { ...h, 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(req.method === 'HEAD' ? undefined : readFileSync(file));
  });
  return new Promise((ok, no) => { server.on('error', no); server.listen(port, '127.0.0.1', () => ok(server)); });
}
if (process.argv[1]?.endsWith('serve.mjs')) {
  for (let port = Number(process.env.PORT) || 4321; ; port++) {
    try { await start(port); console.log(`Open http://localhost:${port}  (Ctrl+C stops it)`); break; }
    catch (e) { if (e.code !== 'EADDRINUSE') throw e; }
  }
}
