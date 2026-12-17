// Comparison pages. Every competitor fact is quoted from the vendor's own page, with its URL and the date read.
// Every Unupload number comes from our own benchmark (see BENCH). Re-check both before changing a claim.

export const CHECKED = '14 December 2026'; // default; a competitor's own `checked` wins
export const checkedOn = (c: Competitor) => c.checked ?? CHECKED;

/** Our measured results (Chrome, 8-core laptop CPU, no GPU). Keep honest: these are the slow path. */
export const BENCH = {
  device: 'an 8-core laptop CPU with no GPU acceleration (Chrome, December 2026)',
  transcribe: '15 minutes of Spanish audio transcribed in 4 min 54 s (3.1× real time, Base model)',
  subtitles: 'A 55-minute video subtitled at about 2.8× real time (Base model)',
  burn: 'Subtitles burned into a 55-minute video in 3 minutes, at the original resolution',
  big: 'A 625 MB video opened and its audio read in 27 seconds',
  copy: 'A 31 MB 1080p MP4 changed to MOV in 1 second (copied, no quality loss)',
  encode: 'The same video re-encoded to a 720p MP4 in 6 seconds, or a 720p WebM in 9 seconds',
  bg: 'A 2550 × 3188 portrait cut out in 5 seconds and downloaded at the same 2550 × 3188 size, once the 7 MB model had loaded',
  vocals: 'An 11-second song split into vocals and music in 2 seconds (about 4.5× real time); Firefox is slower, about real time',
};

export interface Row { feature: string; them: string; us: string; src?: string }
export interface Competitor {
  slug: string;             // used in URLs: /alternatives/<slug>, /compare/<slug>-vs-unupload
  name: string;
  site: string;             // their domain, shown as text only (no logo)
  task: string;             // what both do, e.g. "auto subtitles"
  tool: string;             // our tool page slug
  hook: string;             // the free-plan gate we remove, one sentence
  limits: string;           // the same, as a short scannable line for lists
  rows: Row[];
  theyWin: string[];        // honest: where they are the better choice
  weWin: string[];
  checked?: string;         // date its facts were read, when not CHECKED
  about?: string;           // what kind of service it is, when not "a cloud service with a free plan and paid upgrades"
  price?: string;           // its Price cell, when not "Free plan, paid plans to lift limits"
  label?: string;           // the table's column heading, when not "<name> free plan"
  gone?: { note: string; src: string }; // shut down or moved: gets an alternative page only, no "vs" page
}

const SUB_US = {
  watermark: 'No watermark, ever',
  res: 'Same resolution as your video (tested at 1280×720 and 320×180)',
  minutes: 'No minute caps in the tool; long videos just take longer',
  signup: 'No account',
  upload: 'Never uploaded: runs in your browser',
  files: 'SRT and VTT, free',
};

const BG_US = {
  free: 'Unlimited, at your photo’s full size (tested at 2550 × 3188)',
  signup: 'No account',
  works: 'Photos of people; products, pets and objects often fail',
  touch: 'None yet; edges can need cleanup',
  upload: 'Never uploaded: runs in your browser',
};

// Canva's free background remover: shared by the Canva page and the remove.bg page (remove.bg now sends people there).
const CANVA_ROWS: Row[] = [
  { feature: 'Free high-resolution downloads', them: 'A limited number; unlimited needs a paid plan', us: BG_US.free, src: 'https://www.canva.com/features/background-remover/' },
  { feature: 'Account', them: 'Log in or create a Canva account if prompted', us: BG_US.signup, src: 'https://www.canva.com/features/background-remover/' },
  { feature: 'What it works on', them: 'People, products, animals, objects and logos', us: BG_US.works, src: 'https://www.canva.com/features/background-remover/' },
  { feature: 'Touch-up tools', them: 'Erase and Restore brushes for hair, fur and edges', us: BG_US.touch, src: 'https://www.canva.com/features/background-remover/' },
  { feature: 'Where your photo goes', them: 'Uploaded to Canva', us: BG_US.upload, src: 'https://www.canva.com/features/background-remover/' },
];
const CANVA_WIN = [
  'Works on products, animals, objects and logos, not just people.',
  'Erase and Restore brushes to fix hair, fur and edges by hand, plus bulk removal.',
  'A full design editor: new backgrounds, templates, text and resizing in one place.',
];
const CANVA_US = [
  'No download limit and no account: every cutout is free at full size.',
  'Your photo never leaves your device, which matters for personal or client photos.',
  'Open source, so you can check exactly what happens to your photo.',
];

const VOX_US = {
  upload: 'Never uploaded: runs in your browser',
  minutes: 'No minute caps; long songs just take longer',
  dl: 'Both tracks, as WAV, free',
  files: 'Audio, and the soundtrack of video files',
};

const CV_US = {
  daily: 'No daily limit',
  size: 'No set limit; the result needs free space on your device',
  time: 'No time limit; long videos just take longer',
  queue: 'No queue: it runs on your device',
  upload: 'Never uploaded: runs in your browser',
  signup: 'No account',
};

export const COMPETITORS: Competitor[] = [
  {
    slug: 'canva',
    name: 'Canva',
    site: 'canva.com',
    checked: '17 December 2026',
    task: 'background removal',
    tool: 'remove-background-from-photo',
    hook: 'Canva’s background remover gives a limited number of free high-resolution downloads and asks you to log in; unlimited downloads need a paid plan.',
    limits: 'Limited free HD downloads · account',
    rows: CANVA_ROWS,
    theyWin: CANVA_WIN,
    weWin: CANVA_US,
  },
  {
    slug: 'photoroom',
    name: 'Photoroom',
    site: 'photoroom.com',
    checked: '17 December 2026',
    task: 'background removal',
    tool: 'remove-background-from-photo',
    hook: 'Photoroom lists no free plan on its pricing page: you can start free, but high-resolution exports need a paid plan.',
    limits: 'None listed · HD exports paid',
    price: 'Paid from $7.50 a month billed yearly ($12.99 monthly), 1,000 exports a month',
    rows: [
      { feature: 'Free plan', them: 'None on its pricing page; you can start free', us: 'Everything is free', src: 'https://www.photoroom.com/pricing' },
      { feature: 'High-resolution downloads', them: 'Need a paid plan', us: BG_US.free, src: 'https://www.photoroom.com/tools/background-remover' },
      { feature: 'Made for', them: 'Product photos for online stores', us: BG_US.works, src: 'https://www.photoroom.com/tools/background-remover' },
    ],
    theyWin: [
      'Built for product photos: clean cutouts of items, white backgrounds and shadows for online stores.',
      'Batch editing, AI backgrounds and an API for whole catalogues.',
      'Apps for phone and desktop, and their servers do the heavy work.',
    ],
    weWin: [
      'Full-size downloads free, with no plan or trial.',
      'Your photo never leaves your device.',
      'Open source and free for good, with nothing to upsell.',
    ],
  },
  {
    slug: 'remove-bg',
    name: 'remove.bg',
    site: 'remove.bg',
    checked: '17 December 2026',
    task: 'background removal',
    tool: 'remove-background-from-photo',
    gone: { note: 'Most remove.bg services moved to Canva on 1 December 2026, and remove.bg now sends you to Canva’s background remover.', src: 'https://www.remove.bg/' },
    hook: 'Canva, where remove.bg now sends you, gives a limited number of free high-resolution downloads and asks you to log in.',
    limits: 'Moved to Canva on 1 December 2026',
    label: 'Canva (where remove.bg sends you now)',
    rows: CANVA_ROWS,
    theyWin: CANVA_WIN,
    weWin: CANVA_US,
  },
  {
    slug: 'lalal-ai',
    name: 'LALAL.AI',
    site: 'lalal.ai',
    checked: '15 December 2026',
    task: 'vocal removal',
    tool: 'remove-vocals-from-song',
    hook: 'LALAL.AI’s free plan lets you preview results but not download them, with 10 minutes of processing and a 200 MB file limit.',
    limits: 'Previews only, no downloads · 10 minutes · 200 MB',
    price: 'Free previews; paid from $7.50 a month, billed yearly',
    rows: [
      { feature: 'Download the results', them: 'Not on the free plan: previews only', us: VOX_US.dl, src: 'https://www.lalal.ai/pricing/' },
      { feature: 'Free processing', them: '10 minutes', us: VOX_US.minutes, src: 'https://www.lalal.ai/pricing/' },
      { feature: 'File size', them: '200 MB upload limit', us: 'No set limit', src: 'https://www.lalal.ai/pricing/' },
      { feature: 'What it can split out', them: 'Vocals, drums, bass, guitars, piano, synth, strings, wind and more', us: 'Vocals and music (2 stems)', src: 'https://www.lalal.ai/pricing/' },
      { feature: 'Where your song goes', them: 'Uploaded to their servers', us: VOX_US.upload, src: 'https://www.lalal.ai/pricing/' },
    ],
    theyWin: [
      'Many more stems: drums, bass, guitars, piano, synth, strings and wind, not just vocals and music.',
      'Their own newer separation models, so cleaner results on hard mixes, plus a VST plugin and API on Pro.',
      'Their servers do the work, so a slow phone isn’t a bottleneck.',
    ],
    weWin: [
      'You can download both tracks for free; LALAL.AI’s free plan only previews them.',
      'No minute allowance and no file size cap.',
      'Your song never leaves your device, which matters for unreleased music.',
    ],
  },
  {
    slug: 'vocalremover-org',
    name: 'vocalremover.org',
    site: 'vocalremover.org',
    checked: '15 December 2026',
    task: 'vocal removal',
    tool: 'remove-vocals-from-song',
    about: 'a free online service, supported by donations',
    hook: 'vocalremover.org is free and fast, but your song is processed by its online service, and its privacy policy doesn’t say how long songs are kept.',
    limits: 'Free · processed online · audio files only',
    price: 'Free; donations welcome on Patreon',
    rows: [
      { feature: 'Speed', them: 'About 10 seconds, per their page', us: 'About 4.5× real time in Chrome; slower in Firefox', src: 'https://vocalremover.org/' },
      { feature: 'Files it takes', them: 'Audio files (WAV, MP3, AAC, OGG, WMA, FLAC, ALAC, AIFF)', us: VOX_US.files, src: 'https://vocalremover.org/' },
      { feature: 'Where your song goes', them: 'Processed by their online service; their privacy policy doesn’t say how long songs are kept', us: VOX_US.upload, src: 'https://vocalremover.org/privacy-policy' },
    ],
    theyWin: [
      'Fast on any device, because their servers do the work.',
      'More music tools on one site: a stem splitter, pitch changer, key and BPM finder, cutter, joiner and karaoke.',
      'Genuinely free too, so if privacy isn’t a concern it’s a fine choice.',
    ],
    weWin: [
      'Your song never leaves your device, which matters for unreleased or client music.',
      'Takes video files too, and removes the vocals from their soundtrack.',
      'Open source, so you can check exactly what happens to your file.',
    ],
  },
  {
    slug: 'freeconvert',
    checked: '15 December 2026',
    name: 'FreeConvert',
    site: 'freeconvert.com',
    task: 'video and audio conversion',
    tool: 'convert-video-and-audio',
    hook: 'FreeConvert’s free use is capped at 20 conversion minutes a day, 5 minutes per file and 1 GB per file.',
    limits: '20 minutes a day · 5 minutes per file · 1 GB',
    rows: [
      { feature: 'Free daily allowance', them: '20 conversion minutes a day', us: CV_US.daily, src: 'https://www.freeconvert.com/pricing' },
      { feature: 'Per file', them: 'Up to 5 conversion minutes', us: CV_US.time, src: 'https://www.freeconvert.com/pricing' },
      { feature: 'Free file size', them: '1 GB', us: CV_US.size, src: 'https://www.freeconvert.com/video-converter' },
      { feature: 'Account', them: 'Not needed on the website', us: CV_US.signup, src: 'https://www.freeconvert.com/pricing' },
      { feature: 'Where your file goes', them: 'Uploaded to their servers, deleted after 8 hours', us: CV_US.upload, src: 'https://www.freeconvert.com/video-converter' },
    ],
    theyWin: [
      'Far more formats: over 60 video formats, plus images, documents and PDFs.',
      'Fine control: bitrate, codec and many other settings, plus trimming, cropping and compression tools.',
      'Their servers do the work, so an old phone isn’t a bottleneck, and files can come from Dropbox, Google Drive or OneDrive.',
    ],
    weWin: [
      'No daily allowance, no per-file time cap and no account.',
      'Changing the container (MOV, MKV or WebM to MP4 when the codecs fit) is instant and lossless, with no upload or download wait.',
      'Your video never leaves your device, which matters for private or client footage.',
    ],
  },
  {
    slug: 'cloudconvert',
    checked: '15 December 2026',
    name: 'CloudConvert',
    site: 'cloudconvert.com',
    task: 'video and audio conversion',
    tool: 'convert-video-and-audio',
    hook: 'CloudConvert’s free plan gives 10 conversions a day, files up to 1 GB and 5 minutes of processing each, at low priority.',
    limits: '10 conversions a day · 1 GB · 5 minutes each',
    rows: [
      { feature: 'Free daily allowance', them: '10 conversions a day', us: CV_US.daily, src: 'https://cloudconvert.com/pricing' },
      { feature: 'Processing time per file', them: 'Up to 5 minutes', us: CV_US.time, src: 'https://cloudconvert.com/pricing' },
      { feature: 'Free file size', them: '1 GB', us: CV_US.size, src: 'https://cloudconvert.com/pricing' },
      { feature: 'Priority', them: 'Low on the free plan', us: CV_US.queue, src: 'https://cloudconvert.com/pricing' },
      { feature: 'Where your file goes', them: 'Uploaded, kept only for processing, then deleted', us: CV_US.upload, src: 'https://cloudconvert.com/security' },
    ],
    theyWin: [
      'Many more formats, across video, audio, images and documents, with detailed encoder settings.',
      'A full API on every plan, including free, for automating conversions.',
      'ISO 27001 certified, and their servers do the work, so device speed doesn’t matter.',
    ],
    weWin: [
      'No daily conversion count, no processing time cap and no low-priority queue.',
      'Changing the container when the codecs fit is instant and lossless, with no upload wait.',
      'Your file never leaves your device at all.',
    ],
  },
  {
    slug: 'veed',
    name: 'VEED',
    site: 'veed.io',
    task: 'auto subtitles',
    tool: 'add-subtitles-to-video',
    hook: 'VEED’s free plan adds a watermark, exports at 720p and includes 10 subtitle minutes a month.',
    limits: 'Watermark · 720p · 10 subtitle minutes a month',
    rows: [
      { feature: 'Watermark on free exports', them: 'Yes, on all free exports', us: SUB_US.watermark, src: 'https://support.veed.io/en/articles/10531327-how-to-export-your-project' },
      { feature: 'Free export resolution', them: '720p', us: SUB_US.res, src: 'https://support.veed.io/en/articles/10531327-how-to-export-your-project' },
      { feature: 'Free subtitle minutes', them: '10 minutes a month', us: SUB_US.minutes, src: 'https://www.veed.io/pricing/plans.md' },
      { feature: 'Download SRT/VTT files', them: 'Needs a paid plan, per their FAQ', us: SUB_US.files, src: 'https://www.veed.io/tools/auto-subtitle-generator-online' },
      { feature: 'Account', them: 'Sign-up to start', us: SUB_US.signup, src: 'https://www.veed.io/pricing' },
      { feature: 'Where your video goes', them: 'Uploaded to their cloud editor', us: SUB_US.upload },
    ],
    theyWin: [
      'A full online video editor: trimming, music, templates, brand kits and team sharing.',
      'Subtitle translation into many languages and styled caption templates.',
      'The work runs on their servers, so a slow phone isn’t a bottleneck.',
    ],
    weWin: [
      'No watermark and no resolution drop, so the video is ready to post.',
      'No monthly minute allowance and no account.',
      'Your video stays on your device, which matters for private or client footage.',
    ],
  },
  {
    slug: 'kapwing',
    name: 'Kapwing',
    site: 'kapwing.com',
    task: 'auto subtitles',
    tool: 'add-subtitles-to-video',
    hook: 'Kapwing’s free plan watermarks every export, caps exports at 720p and 4 minutes, and auto-subtitles up to 10 minutes.',
    limits: 'Watermark · 720p · 4-minute exports',
    rows: [
      { feature: 'Watermark on free exports', them: 'Yes, including subtitled videos', us: SUB_US.watermark, src: 'https://www.kapwing.com/subtitles' },
      { feature: 'Free export resolution', them: '720p', us: SUB_US.res, src: 'https://www.kapwing.com/pricing' },
      { feature: 'Free export length', them: '4 minutes per export, 30 minutes a month', us: 'No limit: subtitles burned into a 55-minute video in our test', src: 'https://www.kapwing.com/pricing' },
      { feature: 'Free auto-subtitles', them: 'Up to 10 minutes', us: SUB_US.minutes, src: 'https://www.kapwing.com/pricing' },
      { feature: 'Upload size (free)', them: '2 GB, files kept 3 days', us: 'No upload. Opened a 625 MB file in 27 s', src: 'https://www.kapwing.com/pricing' },
      { feature: 'Account', them: 'Sign-in to start', us: SUB_US.signup, src: 'https://www.kapwing.com/pricing' },
    ],
    theyWin: [
      'A complete browser video editor with collaboration and cloud storage.',
      'Subtitle translation into 100+ languages.',
      'Processing happens on their servers, so it’s the same speed on any device.',
    ],
    weWin: [
      'Longer than 4 minutes? Unupload exports the whole video, with no watermark.',
      'Full resolution, not 720p.',
      'Nothing to upload or wait for: the file never leaves your computer.',
    ],
  },
  {
    slug: 'turboscribe',
    name: 'TurboScribe',
    site: 'turboscribe.ai',
    task: 'transcription',
    tool: 'transcribe-audio-to-text',
    hook: 'TurboScribe’s free plan allows 3 transcripts a day, each up to 30 minutes, after you sign up.',
    limits: '3 files a day · 30 minutes each · sign-up',
    rows: [
      { feature: 'Free transcripts', them: '3 a day', us: 'Unlimited', src: 'https://turboscribe.ai/pricing' },
      { feature: 'Free file length', them: 'Up to 30 minutes each', us: 'No limit in the tool; long files just take longer', src: 'https://turboscribe.ai/pricing' },
      { feature: 'Account', them: 'Sign up with email', us: 'No account', src: 'https://turboscribe.ai/pricing' },
      { feature: 'Where your audio goes', them: 'Uploaded and stored on their servers (mainly in the US)', us: 'Never uploaded: runs in your browser', src: 'https://turboscribe.ai/blog/security-and-privacy-faq' },
      { feature: 'Export formats', them: 'DOCX, PDF, TXT, SRT, VTT', us: 'TXT, SRT, DOCX', src: 'https://turboscribe.ai/' },
      { feature: 'Languages', them: '98+', us: 'About 99', src: 'https://turboscribe.ai/' },
    ],
    theyWin: [
      'It runs on their servers, so long files don’t depend on how fast your device is.',
      'PDF export, bulk exports and translation on the paid plan.',
      'Batch uploads of many files at once (paid).',
    ],
    weWin: [
      'No daily limit and no 30-minute cap on the free side, because there is no paid side.',
      'No account and no upload, so confidential interviews stay on your device.',
      'Works offline once the model is cached.',
    ],
  },
  {
    slug: 'happyscribe',
    name: 'HappyScribe',
    site: 'happyscribe.com',
    task: 'transcription',
    tool: 'transcribe-audio-to-text',
    hook: 'HappyScribe’s free plan gives 10 minutes of file transcription, once, and watermarks MP4 exports.',
    limits: '10 minutes, once · watermarked MP4 · sign-up',
    rows: [
      { feature: 'Free file transcription', them: '10 minutes, one-time', us: 'Unlimited', src: 'https://www.happyscribe.com/pricing' },
      { feature: 'Watermark', them: 'On free MP4 exports', us: 'None', src: 'https://www.happyscribe.com/pricing' },
      { feature: 'Free export formats', them: 'DOCX, TXT, SRT, MP4 (watermarked)', us: 'TXT, SRT, DOCX (and VTT/MP4 in the subtitle tool)', src: 'https://www.happyscribe.com/pricing' },
      { feature: 'Account', them: 'Sign-up', us: 'No account', src: 'https://www.happyscribe.com/pricing' },
      { feature: 'Where your audio goes', them: 'Uploaded to their cloud service', us: 'Never uploaded: runs in your browser' },
      { feature: 'Languages', them: '150+ languages and dialects', us: 'About 99', src: 'https://www.happyscribe.com/pricing' },
    ],
    theyWin: [
      'More languages and dialects, plus human-made transcripts if you pay for them.',
      'Meeting recorder, team workspace and an editor built for professional subtitling.',
      'Server processing, so device speed doesn’t matter.',
    ],
    weWin: [
      'Unlimited free transcription instead of a one-time 10 minutes.',
      'No watermark and no account.',
      'Audio never leaves your device.',
    ],
  },
];

export const bySlug = (s: string) => COMPETITORS.find((c) => c.slug === s);
