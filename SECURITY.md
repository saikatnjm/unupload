# Security Policy

## Supported versions

Only the live site at [unupload.pages.dev](https://unupload.pages.dev) and the `main` branch get security fixes.

## Reporting a vulnerability

Please **don't open a public issue**. Report it privately through GitHub's
[private vulnerability reporting](https://github.com/saikatnjm/unupload/security/advisories/new).
You'll get a reply within a week, and a fix is deployed as soon as possible.

## What Unupload can access

So you can judge the impact of a bug:

- **Your files:** only the file you pick or drop, read inside your browser tab. It is never sent over the network.
- **Temporary storage:** when you burn subtitles into a video, the output is written to the browser's private file storage (OPFS) for this site, then saved where you choose. Old temporary files are deleted the next time the tool runs.
- **Hand-over from the home page:** a file you pick on the home page is kept in this site's IndexedDB just long enough to open it on the tool page, then deleted.
- **Cache:** AI model files are kept in the browser's Cache Storage so they don't download again. Pages and scripts are cached by a service worker for offline use. You can clear both in your browser's site settings.
- **Network:** the page itself (Cloudflare Pages), model files from huggingface.co, the ONNX Runtime from cdn.jsdelivr.net, and Cloudflare Web Analytics (page views, no cookies). Nothing else.
- **No accounts, no cookies, no server-side code.** The site is static files only.
