# Contributing to Unupload

Thanks for helping! Bug reports, fixes, translations, browser and phone test results, and ideas for new tools are all welcome.

## Reporting a bug

Open an [issue](https://github.com/saikatnjm/unupload/issues/new/choose) and include:

- the page (for example `/transcribe-audio-to-text`) and the model you picked;
- your browser and version, and the device (laptop, phone model);
- the file type, size and length (please don't attach private files);
- what the page said, and any red errors from the browser console (F12, then Console).

## Running it

```bash
npm install --ignore-scripts
npm run dev      # http://localhost:4321
npm run build    # builds dist/ and runs the size budget check
```

`--ignore-scripts` skips the native `onnxruntime-node` download that a dependency asks for; the site only uses the browser runtime.

## The rules

These keep Unupload what it is. A pull request that breaks one won't be merged, however nice it is otherwise.

1. **Nothing is ever uploaded.** Files are processed in the browser only. No server-side processing, no "upload for faster results", no sending file names or contents anywhere, not even for errors or analytics.
2. **Permissive licences only.** Code and model weights must be MIT, Apache-2.0, BSD, MPL-2.0 or LGPL (LGPL only as a separate, unmodified file, like the LAME and FFmpeg AAC encoder WebAssembly files and libheif), and the weights' licence must clearly allow commercial use. Never GPL or AGPL code (for example ffmpeg.wasm builds with x264/x265, Ghostscript, MuPDF, `@imgly/background-removal`, potrace) and never non-commercial weights (for example RMBG-1.4, NLLB, CodeFormer). Read the actual LICENSE file, and add every new dependency to `src/data/licenses.ts` so it shows on `/licenses`.
3. **Stay light and fast.** Many visitors are on mid-range Android phones and mobile data. Content pages ship almost no JavaScript, models load only when someone presses the button, the model size is shown before it downloads, and heavy work runs in a Web Worker. `npm run build` enforces the size budget: please don't raise it.
4. **Honest copy.** Every claim must be true and checkable. Competitor facts in `src/data/compare.ts` need the vendor's own URL and the date you read it; Unupload numbers must come from a real run. No competitor logos anywhere.
5. **Clean UI.** One accent colour (Tangerine), the tool above the fold, no popups, carousels, stock images or dark patterns.

## Adding a tool page

1. Add the tool to `src/data/tools.ts`: slug (the search phrase, e.g. `remove-vocals-from-song`), title, description, steps, FAQ and related tools.
2. Put the heavy work in `src/workers/`, the page logic in `src/tools/`, and reuse `ToolShell.astro` for the file picker, progress, errors and downloads.
3. Check it in Chrome and Firefox, on a desktop and a phone-sized window, with a small and a large file.
4. Run `npm run build` and make sure every page passes the budget.

## Pull requests

- One topic per pull request, with a short description of what changed and how you tested it (browsers, devices, file sizes).
- Keep the style of the file you're editing.
- Plain-English UI text: sentence case, short sentences, no "please" or exclamation marks in system messages.

## Translations

Routes are ready for more languages (Portuguese and Spanish are next). If you'd like to translate, open an issue first so we can agree on the wording for the tool names, which matter for search.
