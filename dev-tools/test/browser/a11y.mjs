// Checks every page for things a keyboard or screen reader user would trip over: unnamed controls, skipped headings,
// repeated ids, low contrast (WCAG AA) in both themes, and a visible focus mark. Does not replace trying a screen reader.
import { chromium } from 'playwright-core';
import { readdirSync } from 'node:fs';
import { start } from '../../scripts/serve.mjs';
const port = Number(process.env.PORT ?? 4790), server = await start(port), b = await chromium.launch({ executablePath: process.env.CHROME, headless: true });
let bad = 0;
for (const colorScheme of ['light', 'dark']) {
  const p = await (await b.newContext({ colorScheme, viewport: { width: 1366, height: 860 } })).newPage(); p.setDefaultTimeout(5000);
  for (const f of readdirSync(new URL('../../../dist/dev/', import.meta.url)).filter((x) => x.endsWith('.html'))) {
    await p.goto(`http://localhost:${port}/dev/${f === 'index.html' ? '' : f.slice(0, -5)}`);
    const sample = p.locator('#sample'); if (await sample.count()) { await sample.click(); await p.waitForTimeout(250); }
    const found = await p.evaluate(() => {
      const out = [], seen = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }), tag = (e) => `<${e.tagName.toLowerCase()}${e.id ? ' #' + e.id : ''}${e.className ? ' .' + e.className : ''}> ${(e.textContent ?? '').trim().slice(0, 40)}`;
      const name = (e) => (e.getAttribute('aria-label') || (e.getAttribute('aria-labelledby') ?? '').split(' ').map((i) => document.getElementById(i)?.textContent).join('') || [...(e.labels ?? [])].map((l) => l.textContent).join('') || (e.matches('input,select,textarea') ? '' : e.textContent) || e.title || '').trim();
      for (const e of document.querySelectorAll('button,a[href],input:not([hidden]),select,textarea,[tabindex="0"]')) if (seen(e) && !name(e)) out.push('no name: ' + tag(e));
      for (const e of document.querySelectorAll('pre,div,span,p,code')) if ((e.hasAttribute('aria-label') || e.tabIndex === 0) && !(e.getAttribute('role') && e.getAttribute('aria-label'))) out.push('label or tab stop without a role and a name: ' + tag(e));
      for (const e of document.querySelectorAll('[role=treeitem]')) if (!e.getAttribute('aria-level') || !e.getAttribute('aria-setsize')) out.push('tree item without its place: ' + tag(e));
      for (const e of document.querySelectorAll('table')) if (!e.getAttribute('aria-label')) out.push('table without a name');
      const ids = [...document.querySelectorAll('[id]')].map((e) => e.id); for (const i of new Set(ids.filter((x, k) => ids.indexOf(x) !== k))) out.push('repeated id: ' + i);
      let last = 0; for (const h of document.querySelectorAll('h1,h2,h3,h4')) if (seen(h)) { const l = +h.tagName[1]; if (l > last + 1) out.push('heading skipped: ' + tag(h)); last = l; }
      if (document.querySelectorAll('h1').length !== 1) out.push('needs one h1'); if (!document.documentElement.lang) out.push('no language'); if (!document.querySelector('main')) out.push('no main');
      const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), rgb = (s, under) => { c.fillStyle = under; c.fillRect(0, 0, 1, 1); c.fillStyle = s; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      const css = (a) => `rgb(${a.join()})`, lum = (a) => { const [r, g, bl] = a.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
      const back = (e) => { const up = []; for (let x = e; x; x = x.parentElement) up.unshift(getComputedStyle(x).backgroundColor); let u = 'rgb(255,255,255)'; for (const s of up) u = css(rgb(s, u)); return u; };
      const done = new Set();
      for (const e of document.querySelectorAll('body *')) {
        if (!seen(e) || e.disabled || ![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) continue;
        const s = getComputedStyle(e), bg = back(e), key = s.color + bg + s.fontSize; if (done.has(key)) continue; done.add(key);
        const x = lum(rgb(s.color, bg)), y = lum(rgb(bg, bg)), r = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05), big = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && +s.fontWeight >= 700);
        if (r < (big ? 3 : 4.5)) out.push(`contrast ${r.toFixed(2)}: ${tag(e)}`);
      }
      return out;
    });
    // Tab through the page: each stop must show an outline, or a frame of its own.
    const stops = new Set(); for (let i = 0; i < 25; i++) { await p.keyboard.press('Tab'); const r = await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const s = getComputedStyle(e), l = e.matches('input[type=radio],input[type=checkbox]') && e.closest('label') ? getComputedStyle(e.closest('label')) : s; return [e.outerHTML.slice(0, 80), s.outlineStyle !== 'none' || l.outlineStyle !== 'none' || (e.nextElementSibling && getComputedStyle(e.nextElementSibling).outlineStyle !== 'none')]; }); if (!r) break; if (!r[1] && !stops.has(r[0])) found.push('no focus mark: ' + r[0]); stops.add(r[0]); }
    if (found.length) { bad += found.length; console.log(`${colorScheme} ${f}\n  ${found.join('\n  ')}`); }
  }
}
console.log(bad ? `${bad} problems` : 'ok: every page in both themes');
await b.close(); server.close?.(); process.exit(bad ? 1 : 0);
