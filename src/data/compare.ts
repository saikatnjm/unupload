// Comparison pages. Every competitor fact is quoted from the vendor's own page, with its URL and the date read.
// Every Unupload number comes from our own benchmark (see BENCH). Re-check both before changing a claim.

export const CHECKED = '14 December 2026';

/** Our measured results (Chrome, 8-core laptop CPU, no GPU). Keep honest: these are the slow path. */
export const BENCH = {
  device: 'an 8-core laptop CPU with no GPU acceleration (Chrome, December 2026)',
  transcribe: '15 minutes of Spanish audio transcribed in 4 min 54 s (3.1× real time, Base model)',
  subtitles: 'A 55-minute video subtitled at about 2.8× real time (Base model)',
  burn: 'Subtitles burned into a 55-minute video in 3 minutes, at the original resolution',
  big: 'A 625 MB video opened and its audio read in 27 seconds',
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
}

const SUB_US = {
  watermark: 'No watermark, ever',
  res: 'Same resolution as your video (tested at 1280×720 and 320×180)',
  minutes: 'No minute caps in the tool; long videos just take longer',
  signup: 'No account',
  upload: 'Never uploaded: runs in your browser',
  files: 'SRT and VTT, free',
};

export const COMPETITORS: Competitor[] = [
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
