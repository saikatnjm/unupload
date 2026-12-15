<div align="center">

# Unupload

**AI video, audio and image tools that never upload your files.**

Transcribe audio, add subtitles to video, remove vocals from songs, remove backgrounds from photos of people, convert video and audio, and more, free, with no signup, no watermark and no limits.
The AI runs in your browser, so your files never leave your device.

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

Unupload downloads the AI model to your browser once and does the work on your own device. Nothing is uploaded, so there is nothing to cap, queue or watermark.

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

## How it works

- **Speech to text:** [OpenAI Whisper](https://github.com/openai/whisper) (Tiny, Base or Small, 8-bit) through [Transformers.js](https://github.com/huggingface/transformers.js) and [ONNX Runtime Web](https://onnxruntime.ai/). It uses WebGPU when the browser has it and falls back to WebAssembly on the CPU (multi-threaded, half your cores at most, so laptops stay cool).
- **Vocal remover:** [Spleeter](https://github.com/deezer/spleeter), Deezer's 2-stem model (MIT), converted to ONNX with sherpa-onnx's Apache-2.0 script and pinned to a checked version. The STFT, masks and inverse STFT follow Deezer's reference code, with Deezer's "average" option above 11 kHz so the music keeps its high end.
- **Background remover:** [MODNet](https://github.com/ZHKKKe/MODNet) portrait matting (code and models Apache-2.0), 8-bit ONNX (7 MB) through Transformers.js. We chose it over stronger general models because those were trained on data that forbids commercial use.
- **Converter:** [Mediabunny](https://mediabunny.dev/) copies the video and audio into the new container when they already fit (fast, lossless) and otherwise re-encodes with the browser's encoders. MP3 uses [LAME](https://lame.sourceforge.io/) (LGPL), FLAC uses libFLAC (BSD), and AAC falls back to FFmpeg's AAC encoder (LGPL, no GPL parts) in browsers without one. A video is never returned without its picture or sound: if the browser can't encode a track, you get a clear message instead.
- **Reading and writing media:** [Mediabunny](https://mediabunny.dev/) with the browser's WebCodecs. Files are read in pieces straight from disk, so large videos don't need to fit in memory. Burned-in subtitles are written to the browser's private file storage, then saved where you choose.
- **Long recordings:** audio is cut into 30-second windows, the same way Whisper's reference code does it. Silent parts are skipped and the language is detected from the first speech.
- **Heavy work runs in Web Workers**, so the page stays responsive, and every step shows progress and the time left.

### What goes over the network

Only these, and never your file:

| Request | When | Why |
|---|---|---|
| The page itself (Cloudflare Pages) | When you open it | Static HTML, CSS and JS |
| Whisper, Spleeter and MODNet model files (huggingface.co) | The first time you run a model | Shown with its size before it starts; cached by your browser afterwards |
| ONNX Runtime `.wasm` (cdn.jsdelivr.net) | The first time you run a tool | The runtime is too large for Cloudflare Pages' 25 MiB file limit |
| Cloudflare Web Analytics | When you open a page | Counts page views without cookies or cross-site tracking |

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

Phones default to the Tiny model (41 MB) to keep downloads small and speed reasonable.

## Browser support

Chrome and Edge (desktop and Android) are best, with WebGPU where the device supports it. Firefox works on the CPU path. Safari is not tested yet: reports are welcome.

## Run it locally

Needs Node.js 22.23 or newer (24 recommended; Cloudflare builds with 24).

```bash
git clone https://github.com/saikatnjm/unupload.git
cd unupload
npm install --ignore-scripts   # skips onnxruntime-node's native download; the site doesn't use it
npm run dev                    # http://localhost:4321
npm run build                  # static site in dist/, then the size budget check
```

`npm run build` fails if any page goes over its size budget (HTML + CSS 25 KB and JS 40 KB, gzipped) or if any file is over Cloudflare Pages' 25 MiB limit.

## Project layout

| Path | What it is |
|---|---|
| `src/config/site.ts` | The site's origin, model host, analytics token and other switches, in one place |
| `src/pages/` | One page per task (`[slug].astro`), plus home, compare, alternatives, licenses and privacy |
| `src/data/` | Tool copy and FAQs (`tools.ts`), sourced comparison facts (`compare.ts`), dependency licences (`licenses.ts`) |
| `src/components/` | The shared tool UI (`ToolShell.astro`), icons, comparison tables |
| `src/core/` | Browser-side helpers: drop zone, progress and time left, model catalogue, captions (SRT/VTT/TXT), DOCX writer |
| `src/workers/` | Whisper transcription and subtitle burn-in, each in its own Web Worker |
| `src/tools/` | The script for each tool page |
| `scripts/check-budget.mjs` | The size budget that runs after every build |
| `public/` | Service worker (offline support), manifest, `_headers`, console signature |

## Contributing

Bug reports, fixes, translations and browser test results are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first: it covers the few hard rules (nothing is ever uploaded, permissive licences only, stay inside the size budget).

## License

The Unupload code is [MIT](LICENSE). It uses only permissively licensed code and models (MIT, Apache-2.0, BSD, MPL-2.0, and LGPL for the MP3 and AAC encoders, loaded as separate files); the full list with each licence is on the [Licenses page](https://unupload.pages.dev/licenses). Whisper is MIT-licensed by OpenAI, Spleeter is MIT-licensed by Deezer, and MODNet is Apache-2.0.

Competitor names are trademarks of their owners and are used only to compare features.
