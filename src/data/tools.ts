import type { Locale } from '../config/site';
import type { IconName } from '../components/Icon.astro';
import { CONVERT, type Target } from './convert';
import { IMAGES } from './images';
import { SQUEEZE } from './squeeze';

export type Group = 'media' | 'images' | 'pdf';
/** Home page sections and header links. */
export const GROUPS: { id: Group; name: string }[] = [
  { id: 'media', name: 'Video and audio' }, { id: 'images', name: 'Photos' }, { id: 'pdf', name: 'PDF' },
];

export interface Tool {
  slug: string;          // URL path, no slashes
  key: 'transcribe' | 'subtitles' | 'vocals' | 'background' | 'convert' | 'img-compress' | 'img-convert' | 'pdf-merge' | 'pdf-compress' | 'video-compress';
  group: Group;          // section on the home page and link in the header
  listed?: false;        // format-pair pages: not in the footer or on the home page
  hub?: { title: string }; // lists every unlisted page with the same key under this heading
  ui?: { accept: string; action: string; pick: string; to?: string }; // file tools: what they open and do
  convert?: { to: Target | null; accept: string }; // converter pages (to: null = format menu)
  nav: string;           // short name for links
  icon: IconName;
  sample: { file: string; lines: [string, string][] }; // illustrative result, labelled "Example"
  title: string;         // <title>
  description: string;   // meta description
  h1: string;
  lead: string;          // one line under the H1
  steps: [string, string, string];
  faq: { q: string; a: string }[];
  related: string[];     // slugs
}

const PRIVACY_FAQ = {
  q: 'Are my files uploaded?',
  a: 'No. The AI model downloads to your browser once and runs on your device. Your file is never sent to any server, so it stays private. You can even turn off Wi-Fi after the model loads.',
};

const en: Tool[] = [
  {
    slug: 'transcribe-audio-to-text',
    key: 'transcribe', group: 'media',
    nav: 'Transcribe audio to text',
    icon: 'text',
    sample: { file: 'interview.mp3 · English', lines: [['00:00', 'So tell me how the project started.'], ['00:04', 'It began as a weekend experiment,'], ['00:07', 'and then people started using it.']] },
    title: 'Transcribe Audio to Text Free, No Upload, No Limits | Unupload',
    description:
      'Free AI transcription that runs in your browser. Turn audio or video into text, SRT or DOCX. No upload, no signup, no minute limits.',
    h1: 'Transcribe audio to text',
    lead: 'Free. No upload, no signup, no limits.',
    steps: [
      'Drop an audio or video file (MP3, WAV, M4A, MP4, MOV, WebM).',
      'Pick the language, or leave it on auto-detect, and press Transcribe.',
      'Edit if needed, then download TXT, SRT or DOCX.',
    ],
    faq: [
      PRIVACY_FAQ,
      { q: 'Is there a time limit?', a: 'No minute caps and no daily limits. Long files simply take longer, and speed depends on your device. A recent laptop with WebGPU is fastest.' },
      { q: 'Which languages work?', a: 'The Whisper model understands about 99 languages, including English, Hindi, Portuguese, Spanish and Indonesian. Accuracy is best for widely spoken languages.' },
      { q: 'How accurate is it?', a: 'It uses OpenAI Whisper, an open-source speech model. The Small model is the most accurate; Tiny is fastest and smallest to download. Clear audio gives the best results.' },
      { q: 'Why does it download a model first?', a: 'The AI runs on your device, so your browser needs the model file once. It is cached, so the next visit starts instantly and works offline.' },
    ],
    related: ['add-subtitles-to-video', 'remove-vocals-from-song'],
  },
  {
    slug: 'add-subtitles-to-video',
    key: 'subtitles', group: 'media',
    nav: 'Add subtitles to video',
    icon: 'cc',
    sample: { file: 'travel-vlog.mp4 · English', lines: [['1', 'We landed just before sunrise'], ['2', 'and the whole city was still asleep.'], ['3', 'First stop: the old market.']] },
    title: 'Add Subtitles to Video Free, No Watermark, No Upload | Unupload',
    description:
      'Auto-generate subtitles with AI in your browser. Export SRT or VTT, or burn captions into your video at full resolution. No watermark, no upload, no signup.',
    h1: 'Add subtitles to video',
    lead: 'Free. No upload, no watermark, no limits.',
    steps: [
      'Drop your video (MP4, MOV, WebM).',
      'Press Generate subtitles, then fix any words in the editor.',
      'Download SRT or VTT, or burn the subtitles into the video.',
    ],
    faq: [
      PRIVACY_FAQ,
      { q: 'Is there a watermark?', a: 'No. The captioned video is yours, with no logo, at the same resolution as the original.' },
      { q: 'Is there a length or quality limit?', a: 'No caps. Long or 4K videos take longer to process on slower devices, and burning subtitles into very large files needs enough free memory.' },
      { q: 'What is the difference between SRT and burned-in subtitles?', a: 'An SRT or VTT file is a separate caption track that players and YouTube can turn on or off. Burned-in subtitles are drawn onto the video itself, so they show everywhere, including Instagram and WhatsApp.' },
      { q: 'Which languages work?', a: 'About 99 languages via the Whisper speech model, with automatic language detection.' },
    ],
    related: ['transcribe-audio-to-text', 'remove-vocals-from-song'],
  },
  {
    slug: 'remove-vocals-from-song',
    key: 'vocals', group: 'media',
    nav: 'Vocal remover',
    icon: 'mic-off',
    sample: { file: 'my-song.mp3', lines: [['Music', 'my-song (music).wav · karaoke track'], ['Vocals', 'my-song (vocals).wav · a cappella']] },
    title: 'Vocal Remover Free: Remove Vocals From Any Song, No Upload | Unupload',
    description:
      'Free AI vocal remover that runs in your browser. Split a song into a karaoke track and an a cappella. No upload, no signup, no limits.',
    h1: 'Remove vocals from a song',
    lead: 'Free. No upload, no signup, no limits.',
    steps: [
      'Drop a song (MP3, WAV, M4A, FLAC, or a video).',
      'Press Remove vocals. The AI splits the voice from the music.',
      'Listen to both, then download the music and the vocals as WAV.',
    ],
    faq: [
      PRIVACY_FAQ,
      { q: 'How good is it?', a: 'It uses Spleeter, the open-source model from Deezer. It works well for karaoke and practice tracks, but a faint trace of the voice can remain, especially with heavy effects, reverb or backing vocals.' },
      { q: 'Is there a length limit?', a: 'No caps. Longer songs take longer and need more memory; a typical 4-minute song takes well under a minute on a recent laptop.' },
      { q: 'What do I get?', a: 'Two WAV files at CD quality (44.1 kHz, 16-bit stereo): the music without vocals, and the vocals on their own.' },
      { q: 'Can I use it on any song?', a: 'Use it on songs you have the rights to, such as your own recordings, royalty-free music or for private practice. Sharing separated tracks of someone else’s song may need the rights holder’s permission.' },
    ],
    related: ['transcribe-audio-to-text', 'remove-background-from-photo'],
  },
  {
    slug: 'remove-background-from-photo',
    key: 'background', group: 'images',
    nav: 'Remove background',
    icon: 'photo-off',
    sample: { file: 'portrait.jpg', lines: [['PNG', 'portrait (no background).png · transparent'], ['JPG', 'portrait (white background).jpg']] },
    title: 'Remove Background From Photos of People Free, No Upload | Unupload',
    description:
      'Free AI background remover for portraits and photos of people. Runs in your browser: full-size transparent PNG, no upload, no signup, no watermark.',
    h1: 'Remove background from a photo',
    lead: 'Free. No upload. Works best on people.',
    steps: [
      'Choose a photo of a person (JPG, PNG or WebP).',
      'The background is removed right away, on your device.',
      'Download a transparent PNG, or a JPG on white.',
    ],
    faq: [
      PRIVACY_FAQ,
      { q: 'Which photos work best?', a: 'Photos of people: portraits, selfies, profile and ID-style pictures, and people in a scene. Products, pets and objects are not handled well yet.' },
      { q: 'Why only people?', a: 'We only use AI models whose licence clearly allows free use by anyone. This tool uses MODNet, an open-source model made for portraits. The best general-purpose models were trained on data that does not allow that yet.' },
      { q: 'Is the result full size?', a: 'Yes. The PNG has the same resolution as your photo, with no watermark and no limits on size or number of photos.' },
    ],
    related: ['compress-image', 'convert-image', 'heic-to-jpg'],
  },
];
export const TOOLS: Record<Locale, Tool[]> = { en: [...en, ...CONVERT, ...SQUEEZE, ...IMAGES] };
/** Tools shown in the footer and on the home page. */
export const MAIN = TOOLS.en.filter((t) => t.listed !== false);

/** Shown on the home page as "soon"; no page yet. */
export const UPCOMING: { name: string; icon: IconName }[] = [
];
export const toolBySlug = (lang: Locale, slug: string) => TOOLS[lang].find((t) => t.slug === slug);
