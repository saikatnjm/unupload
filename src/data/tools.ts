import type { Locale } from '../config/site';

export interface Tool {
  slug: string;          // URL path, no slashes
  key: 'transcribe' | 'subtitles';
  nav: string;           // short name for links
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
    key: 'transcribe',
    nav: 'Transcribe audio to text',
    title: 'Transcribe Audio to Text Free, No Upload, No Limits | Unupload',
    description:
      'Free AI transcription that runs in your browser. Turn audio or video into text, SRT or DOCX. No upload, no signup, no minute limits.',
    h1: 'Transcribe audio to text',
    lead: 'Free AI transcription for audio and video. No minute caps, no signup, and your file never leaves your device.',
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
    related: ['add-subtitles-to-video'],
  },
  {
    slug: 'add-subtitles-to-video',
    key: 'subtitles',
    nav: 'Add subtitles to video',
    title: 'Add Subtitles to Video Free, No Watermark, No Upload | Unupload',
    description:
      'Auto-generate subtitles with AI in your browser. Export SRT or VTT, or burn captions into your video at full resolution. No watermark, no upload, no signup.',
    h1: 'Add subtitles to video',
    lead: 'Auto-generate subtitles with AI, then download SRT, VTT or a captioned video. No watermark, full resolution, and your video never leaves your device.',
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
    related: ['transcribe-audio-to-text'],
  },
];

export const TOOLS: Record<Locale, Tool[]> = { en };
export const toolBySlug = (lang: Locale, slug: string) => TOOLS[lang].find((t) => t.slug === slug);
