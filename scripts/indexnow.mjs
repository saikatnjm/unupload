// Tell Bing, Yandex and other IndexNow engines about every page after a deploy.
// Run by CI on pushes to main: waits until Cloudflare Pages serves this build's sitemap, then submits its URLs.
// The key is public by design: the engines check it against https://unupload.pages.dev/<key>.txt.
import { readFileSync } from 'node:fs';

const HOST = 'unupload.pages.dev';
const KEY = 'db551aa6259f47bfda4ae8acbaa2df26';
const built = readFileSync('dist/sitemap-0.xml', 'utf8');
const urls = [...built.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
if (process.env.DRY) { console.log(urls.length, 'URLs, first:', urls[0]); process.exit(0); } // DRY=1: check without submitting
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Wait up to 10 minutes for the new deploy to go live (same sitemap and the key file served).
for (let i = 0; ; i++) {
  const [map, key] = await Promise.all([
    fetch(`https://${HOST}/sitemap-0.xml`, { cache: 'no-store' }).then((r) => r.text()).catch(() => ''),
    fetch(`https://${HOST}/${KEY}.txt`, { cache: 'no-store' }).then((r) => r.text()).catch(() => ''),
  ]);
  if (map === built && key.trim() === KEY) break;
  if (i >= 40) { console.log('Deploy not live after 10 minutes; skipping IndexNow.'); process.exit(0); }
  await sleep(15000);
}

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'content-type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList: urls }),
});
// 200 and 202 mean accepted; anything else is logged but never fails the build.
console.log(`IndexNow: ${res.status} for ${urls.length} URLs`);
