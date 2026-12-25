// The ONLY place the site origin lives. Switching to unupload.app = change this + add a 301.
export const SITE_ORIGIN = 'https://unupload.pages.dev'; // keep astro.config.mjs SITE in sync

// Where model files are served from. Dev/early: Hugging Face. Later: the R2 bucket URL.
export const MODEL_HOST = 'https://huggingface.co/';

export const BRAND = {
  name: 'Unupload',
  tagline: 'Video, audio, photo, PDF and developer tools that never upload your files.',
};

export const LOCALES = ['en'] as const; // add 'pt', 'es' later
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

// Cloudflare Web Analytics token (empty = analytics off). Set once the Pages site exists.
export const CF_BEACON_TOKEN = 'a43613d1ad084363b8cecb6f9a853ace';

// Where the ONNX runtime .wasm files come from (they exceed the 25 MiB Pages file limit).
// Empty = transformers.js default (jsDelivr). Later: R2 bucket URL ending in '/'.
export const RUNTIME_HOST = '';

// Google Search Console ownership tag (home page only). Keep it: removing it un-verifies the site.
export const GSC_VERIFICATION = '276Sv_IONvRZdVlnNPs99A_nGS5O3Sn4w9RyAmufPQA';
