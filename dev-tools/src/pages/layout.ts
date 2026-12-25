import { GROUPS } from '../../../src/data/groups.ts';
import { APIFERRY, COFFEE, NAME, ORIGIN } from '../site.ts';
import { TOOLS } from '../tools.ts';
export { TOOLS };

export interface Page { path: string; title: string; description: string; h1: string; body: string; script?: string; wide?: boolean }
export const ferry = (before: string, after = '') => `<p class="ferry">${before} <a href="${APIFERRY}" rel="noopener">Apiferry</a>${after}</p>`;
export const THEME_BOOT = "try{var t=localStorage.getItem('theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}";

export function html(p: Page, a: { css: string; shell: string; script: string; csp: string }): string {
  const title = `${p.title} | ${NAME}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${a.csp}">
<meta name="referrer" content="no-referrer">
<title>${title}</title>
<meta name="description" content="${p.description}">
${p.path === '/dev/404' ? '<meta name="robots" content="noindex">\n' : `<link rel="canonical" href="${ORIGIN}${p.path}">\n<meta property="og:url" content="${ORIGIN}${p.path}">\n`}<meta property="og:site_name" content="${NAME}">
<meta property="og:title" content="${p.title}">
<meta property="og:description" content="${p.description}">
<meta name="color-scheme" content="light dark">
<script>${THEME_BOOT}</script>
<link rel="stylesheet" href="${a.css}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="manifest" href="/manifest.webmanifest">
${a.script ? `<script type="module" src="${a.script}"></script>\n` : ''}<script type="module" src="${a.shell}"></script>
<script src="/signature.js" defer></script>
</head>
<body${p.wide ? ' class="wide"' : ''}>
<a class="skip" href="#main">Skip to the tool</a>
<header>
<a class="brand" href="/">un<span>upload</span></a>
<nav class="site" aria-label="Site">${GROUPS.map((g) => `<a href="/#${g.id}">${g.name}</a>`).join('')}<a href="/dev/" aria-current="${p.path === '/dev/' ? 'page' : 'true'}">Developer</a><a href="/compare">Compare</a></nav>
<label class="theme"><span class="sr">Theme</span><select id="theme"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
</header>
<nav class="kit" aria-label="Developer tools">${TOOLS.map((t) => `<a href="${t.path}"${t.path === p.path ? ' aria-current="page"' : ''}>${t.nav}</a>`).join('')}</nav>
<main id="main">
<h1>${p.h1}</h1>
${p.body}
</main>
<footer><a href="/">All tools</a><a href="/dev/privacy">Privacy and how to check it</a><a href="/dev/about">About</a><a href="/dev/licences">Licences</a><a href="${COFFEE}" rel="noopener">☕ Buy me a coffee</a></footer>
<div id="live" class="sr" role="status"></div>
</body>
</html>
`;
}
