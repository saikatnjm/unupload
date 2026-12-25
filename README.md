<div align="center">

# Unupload

**Video, audio, photo, PDF and developer tools that never upload your files.**

Transcribe audio, add subtitles, remove vocals or backgrounds, convert and compress video, audio and photos, merge and compress PDFs, and format JSON and SQL: free, with no signup, no watermark and no limits.
Everything runs in your browser, so your files never leave your device.

![Free](https://img.shields.io/badge/price-free-c2570c?style=flat-square)
![No upload](https://img.shields.io/badge/uploads-none-c2570c?style=flat-square)
![Runs in the browser](https://img.shields.io/badge/runs%20in-your%20browser-ff9a47?style=flat-square)
![WebGPU + WebAssembly](https://img.shields.io/badge/WebGPU%20%2B%20WebAssembly-supported-ff9a47?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-ff9a47?style=flat-square)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/transcribe-dark.png">
  <img src="docs/transcribe-light.png" width="720" alt="Unupload's transcribe page: the heading, 'Free. No upload, no signup, no limits.' and a large 'Choose audio or video' button in a dashed drop area">
</picture>

**[Open Unupload](https://unupload.pages.dev) · [Compare with other tools](https://unupload.pages.dev/compare) · [Licenses](https://unupload.pages.dev/licenses) · [Privacy](https://unupload.pages.dev/privacy) · [Buy me a coffee](https://buymeacoffee.com/njmsaikat)**

</div>

## Why Unupload

Most online media tools send your file to their servers, then limit what you get for free: a watermark, 720p exports, a few minutes a month, a sign-up wall. Those limits exist because their servers cost money per minute.

Unupload does the work on your own device. AI tools download their model to your browser once; the other tools need no model. Nothing is uploaded, so there is nothing to cap, queue or watermark.

| Free plan, as each vendor states it | Unupload |
|---|---|
| VEED: watermark · 720p · 10 subtitle minutes a month | No watermark, original resolution, no caps |
| Kapwing: watermark · 720p · 4-minute exports | No watermark, original resolution, no caps |
| TurboScribe: 3 files a day · 30 minutes each · sign-up | Any number of files, any length, no account |
| HappyScribe: 10 minutes, once · watermarked MP4 · sign-up | No caps, no watermark, no account |

Each competitor fact links to the vendor's own page, with the date it was checked, on the [comparison pages](https://unupload.pages.dev/compare). They also say honestly where those tools are the better choice.

## Tools

| Tool | What you get | Status |
|---|---|---|
| [Transcribe audio to text](https://unupload.pages.dev/transcribe-audio-to-text) | Audio or video to text in about 99 languages, with auto-detect. Download TXT, SRT or DOCX. | Live |
| [Add subtitles to video](https://unupload.pages.dev/add-subtitles-to-video) | Auto captions you can edit, then download SRT or VTT, or burn them into the video at full resolution. | Live |
| [Vocal remover](https://unupload.pages.dev/remove-vocals-from-song) | Split a song into a karaoke track and an a cappella. Download both as WAV. | Live |
| [Background remover](https://unupload.pages.dev/remove-background-from-photo) | Photos of people to a full-size transparent PNG, or a JPG on white. Made for portraits; products and pets aren't handled well yet. | Live |
| [Video and audio converter](https://unupload.pages.dev/convert-video-and-audio) | MP4, MOV, MKV, WebM, MP3, WAV, FLAC and OGG. Instant when the file can be copied; otherwise re-encoded, with optional 1080p/720p/480p. Plus pages for MP4 to MP3, MOV to MP4, MKV to MP4, WebM to MP4, MP4 to WebM, video to MP3, WAV to MP3, M4A to MP3, FLAC to MP3 and MP3 to WAV. | Live |
| [Compress video](https://unupload.pages.dev/compress-video) | A video under 10, 18, 25, 50, 100 MB or any size, as MP4 (WebM where the browser can't make MP4). Lowers the resolution only when the size needs it. Plus a page for MP4. | Live |
| [Compress photos](https://unupload.pages.dev/compress-image) | JPG, PNG, WebP, AVIF and HEIC photos under an exact size (20 KB to 1 MB, or your own), many at once, with a ZIP download. Plus pages for PNG and JPEG. | Live |
| [Convert photos](https://unupload.pages.dev/convert-image) | WebP, AVIF, HEIC, PNG, JPG, GIF and BMP to JPG, PNG or WebP, many at once. Plus pages for WebP to PNG, WebP to JPG, PNG to JPG, JPG to PNG, AVIF to JPG, PNG to WebP and JPG to WebP. | Live |
| [HEIC to JPG](https://unupload.pages.dev/heic-to-jpg) | iPhone photos to full-size JPG, or [PNG](https://unupload.pages.dev/heic-to-png). | Live |
| [Merge PDF](https://unupload.pages.dev/merge-pdf) | Several PDFs into one, in the order you choose. Links, bookmarks and form fields are kept. | Live |
| [Compress PDF](https://unupload.pages.dev/compress-pdf) | Smaller PDFs, with an optional size limit. Only the pictures are recompressed, so text stays selectable. | Live |
| [Developer tools](https://unupload.pages.dev/dev/) | JSON and SQL formatters, UUID, cron, time, Base64, URL, JWT, regex and compare. No analytics on these pages, and a browser rule stops them from sending anything. | Live |

## How it works

- **Speech to text:** [OpenAI Whisper](https://github.com/openai/whisper) (Tiny, Base or Small, 8-bit) through [Transformers.js](https://github.com/huggingface/transformers.js) and [ONNX Runtime Web](https://onnxruntime.ai/). It uses WebGPU when the browser has it and falls back to WebAssembly on the CPU (multi-threaded, half your cores at most, so laptops stay cool).
- **Vocal remover:** [Spleeter](https://github.com/deezer/spleeter), Deezer's 2-stem model (MIT), converted to ONNX with sherpa-onnx's Apache-2.0 script and pinned to a checked version. The STFT, masks and inverse STFT follow Deezer's reference code, with Deezer's "average" option above 11 kHz so the music keeps its high end.
- **Background remover:** [MODNet](https://github.com/ZHKKKe/MODNet) portrait matting (code and models Apache-2.0), 8-bit ONNX (7 MB) through Transformers.js. We chose it over stronger general models because those were trained on data that forbids commercial use.
- **Converter:** [Mediabunny](https://mediabunny.dev/) copies the video and audio into the new container when they already fit (fast, lossless) and otherwise re-encodes with the browser's encoders. MP3 uses [LAME](https://lame.sourceforge.io/) (LGPL), FLAC uses libFLAC (BSD), and AAC falls back to FFmpeg's AAC encoder (LGPL, no GPL parts) in browsers without one. A video is never returned without its picture or sound: if the browser can't encode a track, you get a clear message instead.
- **Video compressor:** the bitrate comes from the size you pick and the length of the video. When that is too low for the resolution, the resolution goes down, and if the file still comes out too big it is encoded again.
- **Photo tools:** the browser's own decoders and encoders in a worker. To hit a size, quality goes down first, then the dimensions. Small PNGs use a 256-colour palette ([UPNG.js](https://github.com/photopea/UPNG.js), MIT). HEIC uses the browser's decoder if it has one, otherwise [libheif](https://github.com/strukturag/libheif) (LGPL), a separate 2 MB file loaded only then.
- **PDF tools:** [pdf-lib](https://github.com/cantoo-scribe/pdf-lib) (MIT, Cantoo's maintained fork). Compressing replaces the pictures inside the PDF and drops unused objects; pages are never turned into pictures. Protected PDFs are refused with a clear message.
- **Reading and writing media:** [Mediabunny](https://mediabunny.dev/) with the browser's WebCodecs. Files are read in pieces straight from disk, so large videos don't need to fit in memory. Burned-in subtitles are written to the browser's private file storage, then saved where you choose.
- **Developer tools:** plain TypeScript with no framework, under `/dev/`. SQL formatting uses [sql-formatter](https://github.com/sql-formatter-org/sql-formatter) (MIT); everything else is written here. Each page has a strict Content Security Policy with `connect-src 'none'`, so its scripts cannot send what you paste ([how to check](https://unupload.pages.dev/dev/privacy)). They have their own service worker, limited to `/dev/`, which saves all ten tools on the first visit.
- **Long recordings:** audio is cut into 30-second windows, the same way Whisper's reference code does it. Silent parts are skipped and the language is detected from the first speech.
- **Heavy work runs in Web Workers**, so the page stays responsive, and every step shows progress and the time left.

### What goes over the network

Only these, and never your file:

| Request | When | Why |
|---|---|---|
| The page itself (Cloudflare Pages) | When you open it | Static HTML, CSS and JS |
| Whisper, Spleeter and MODNet model files (huggingface.co) | The first time you run a model | Shown with its size before it starts; cached by your browser afterwards |
| ONNX Runtime `.wasm` (cdn.jsdelivr.net) | The first time you run a tool | The runtime is too large for Cloudflare Pages' 25 MiB file limit |
| Cloudflare Web Analytics | When you open a page, except the developer tools | Counts page views without cookies or cross-site tracking |

You can turn off Wi-Fi after the model has loaded, and the tool keeps working.

## Speed

Measured on an 8-core laptop CPU with **no GPU acceleration** (Chrome, December 2026), so these are the slow path. WebGPU is faster.

| Test | Result |
|---|---|
| 15 minutes of Spanish audio, Base model | 4 min 54 s (3.1× real time), Spanish detected automatically |
| 55-minute video, subtitles, Base model | About 2.8× real time |
| Subtitles burned into a 55-minute video | 3 minutes, at the original resolution |
| Opening a 625 MB video and reading its audio | 27 seconds |
| Vocal remover, 11-second song | 2 s in Chrome (about 4.5× real time); about 1× real time in Firefox |
| Background remover, 360 × 450 portrait | 2 s in Chrome, 12 s in Firefox |
| Converter, 31 MB 1080p MP4 | MOV (copy) 1 s; MP4 at 720p 6 s; WebM at 720p 9 s (Chromium) |
| Video compressor, 40 s of 1080p (70 MB) to under 10 MB | 28 s, 9.7 MB at 720p (Chromium) |
| Photo compressor, 40 photos of 1500 × 2000 to under 50 KB each | 22 s (Chromium) |
| Compress PDF, 12 scanned pages (27.6 MB) on Good quality | 876 KB (Chromium) |

Phones default to the Tiny model (41 MB) to keep downloads small and speed reasonable.

## Browser support

Chrome and Edge (desktop and Android) are best, with WebGPU where the device supports it. Firefox works on the CPU path; every tool has been tested in Firefox 162 on Linux, where making videos takes several times longer than in Chrome. Safari is not tested yet: reports are welcome.

## Run it locally

Needs Node.js 22.23 or newer (24 recommended; Cloudflare builds with 24).

```bash
git clone https://github.com/saikatnjm/unupload.git
cd unupload
npm install --ignore-scripts   # skips onnxruntime-node's native download; the site doesn't use it
npm run dev                    # http://localhost:4321
npm run build                  # static site in dist/, then the developer tools and the size budget check
npm run serve                  # serves dist/ with the real headers, http://localhost:4321
npm test                       # type check and unit tests of the developer tools
```

`npm run dev` does not show the developer tools under `/dev/`: use `npm run build` and `npm run serve` for those. After a change in `dev-tools/`, `npm run dev-tools` rebuilds only that part.

The browser tests of the developer tools need a built site and a browser: `CHROME=/path/to/chrome node dev-tools/test/browser/run.mjs` (also `both.mjs`, `a11y.mjs` and `update.mjs`; `FIREFOX=` takes Playwright's Firefox).

`npm run build` fails if any page goes over its size budget (HTML + CSS 25 KB and JS 40 KB, gzipped) or if any file is over Cloudflare Pages' 25 MiB limit.

## Project layout

| Path | What it is |
|---|---|
| `src/config/site.ts` | The site's origin, model host, analytics token and other switches, in one place |
| `src/pages/` | One page per task (`[slug].astro`), plus home, compare, alternatives, licenses and privacy |
| `src/data/` | Tool copy and FAQs (`tools.ts`, `convert.ts`, `images.ts`, `squeeze.ts`), sourced comparison facts (`compare.ts`), dependency licences (`licenses.ts`) |
| `src/components/` | The shared tool UI (`ToolShell.astro`), icons, comparison tables |
| `src/core/` | Browser-side helpers: drop zone, progress and time left, model catalogue, multi-file list, captions (SRT/VTT/TXT), ZIP and DOCX writers |
| `src/workers/` | The heavy work of every tool, in Web Workers |
| `src/tools/` | The script for each tool page |
| `dev-tools/` | The developer tools under `/dev/`: `src/core` (the logic), `src/client` (page scripts and workers), `src/pages`, their own build and tests |
| `scripts/check-budget.mjs` | The size budget that runs after every build |
| `public/` | Service worker (offline support), manifest, `_headers`, console signature |

## Contributing

Bug reports, fixes, translations and browser test results are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first: it covers the few hard rules (nothing is ever uploaded, permissive licences only, stay inside the size budget).

## License

The Unupload code is [MIT](LICENSE). It uses only permissively licensed code and models (MIT, Apache-2.0, BSD, MPL-2.0, and LGPL for the MP3 and AAC encoders and the HEIC decoder, loaded as separate files); the full list with each licence is on the [Licenses page](https://unupload.pages.dev/licenses). Whisper is MIT-licensed by OpenAI, Spleeter is MIT-licensed by Deezer, and MODNet is Apache-2.0.

Competitor names are trademarks of their owners and are used only to compare features.
