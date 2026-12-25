import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { DEV_PATHS } from './dev-tools/src/tools.ts';

// Keep in sync with SITE_ORIGIN in src/config/site.ts.
const SITE = 'https://unupload.pages.dev';

export default defineConfig({
  site: SITE,
  trailingSlash: 'never',
  devToolbar: { enabled: false },
  build: { format: 'file', inlineStylesheets: 'always' },
  integrations: [sitemap({ filter: (p) => !p.includes('/404'), customPages: DEV_PATHS.map((p) => SITE + p) })],
  // Same isolation headers as public/_headers, so WASM threads work locally too.
  server: { headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' } },
  vite: { worker: { format: 'es' } },
});
