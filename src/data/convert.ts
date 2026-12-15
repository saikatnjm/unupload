// Converter pages: one engine, one page per search phrase. Each page has its own steps and FAQ.
import type { Tool } from './tools';

export type Target = 'mp4' | 'webm' | 'mov' | 'mkv' | 'mp3' | 'wav' | 'flac' | 'ogg';
export const AUDIO_ONLY: Target[] = ['mp3', 'wav', 'flac', 'ogg'];
export const TARGETS: { to: Target; label: string }[] = [
  { to: 'mp4', label: 'MP4 (video)' }, { to: 'webm', label: 'WebM (video)' }, { to: 'mov', label: 'MOV (video)' }, { to: 'mkv', label: 'MKV (video)' },
  { to: 'mp3', label: 'MP3 (audio)' }, { to: 'wav', label: 'WAV (audio)' }, { to: 'flac', label: 'FLAC (audio)' }, { to: 'ogg', label: 'OGG (audio)' },
];

const PRIVACY = { q: 'Are my files uploaded?', a: 'No. The conversion runs in your browser, on your device. Your file is never sent to a server, so it stays private and there is no size or daily limit.' };
const LIMITS = { q: 'Is there a file size limit?', a: 'No caps. Large files take longer, and the result is written to your browser’s private storage first, so even long videos don’t need to fit in memory.' };
const VIDEO = 'video/*,.mkv,.mov,.webm,.ts';
const ANY = 'audio/*,video/*,.m4a,.flac,.mkv,.mov,.webm,.ts';

interface Spec { slug: string; from: string; to: Target; accept: string; nav: string; title: string; description: string; steps: [string, string, string]; faq: { q: string; a: string }[]; related: string[] }

const page = (s: Spec): Tool => ({
  slug: s.slug, key: 'convert', nav: s.nav, short: 'Convert', icon: 'convert', listed: false,
  convert: { to: s.to, accept: s.accept },
  sample: { file: `${s.from} to ${s.to.toUpperCase()}`, lines: [['In', `my-file.${s.from === 'video' ? 'mov' : s.from.toLowerCase()}`], ['Out', `my-file.${s.to}`]] },
  title: s.title, description: s.description, h1: `Convert ${s.from} to ${s.to.toUpperCase()}`,
  lead: 'Free. No upload, no signup, no limits.', steps: s.steps, faq: [PRIVACY, ...s.faq, LIMITS], related: s.related,
});

export const CONVERT: Tool[] = [
  {
    slug: 'convert-video-and-audio', key: 'convert', nav: 'Convert video and audio', short: 'Convert', icon: 'convert',
    convert: { to: null, accept: ANY },
    sample: { file: 'holiday.mov → MP4', lines: [['MP4', 'Plays everywhere'], ['MP3', 'Just the sound'], ['WebM', 'Small, for the web']] },
    title: 'Convert Video and Audio Free: MP4, MOV, MKV, MP3, WAV | No Upload | Unupload',
    description: 'Free video and audio converter that runs in your browser. MP4, MOV, MKV, WebM, MP3, WAV, FLAC and OGG. No upload, no signup, no file size limit.',
    h1: 'Convert video and audio', lead: 'Free. No upload, no signup, no limits.',
    steps: ['Choose a video or audio file.', 'Pick the format you want, and the quality if you like.', 'Press Convert, then download the new file.'],
    faq: [
      PRIVACY,
      { q: 'Which formats work?', a: 'You can open MP4, MOV, MKV, WebM, MP3, WAV, FLAC, OGG, AAC and MPEG-TS files, and convert to MP4, MOV, MKV, WebM, MP3, WAV, FLAC or OGG. AVI files can’t be opened yet.' },
      { q: 'Why is it sometimes instant?', a: 'If the video and audio inside your file already suit the new format, they are copied into the new file without re-encoding. That is fast and loses no quality. Otherwise the file is re-encoded on your device.' },
      LIMITS,
    ],
    related: ['mp4-to-mp3', 'mov-to-mp4', 'mkv-to-mp4', 'wav-to-mp3'],
  },
  page({
    slug: 'mp4-to-mp3', from: 'MP4', to: 'mp3', accept: VIDEO, nav: 'MP4 to MP3',
    title: 'MP4 to MP3 Converter Free, No Upload, No Limits | Unupload',
    description: 'Convert MP4 video to MP3 audio in your browser. Choose 128, 192 or 320 kbps. Free, no upload, no signup, no file size limit.',
    steps: ['Choose an MP4 video.', 'Pick the MP3 quality: 192 kbps suits most music and speech.', 'Press Convert and download the MP3.'],
    faq: [{ q: 'Which MP3 quality should I pick?', a: '192 kbps sounds close to the original for most music and is a good default. Choose 320 kbps for the best quality, or 128 kbps for smaller files such as talks and podcasts.' }],
    related: ['video-to-mp3', 'mp4-to-webm', 'convert-video-and-audio'],
  }),
  page({
    slug: 'video-to-mp3', from: 'video', to: 'mp3', accept: VIDEO, nav: 'Video to MP3',
    title: 'Video to MP3 Converter Free: MP4, MOV, MKV, WebM | No Upload | Unupload',
    description: 'Extract the audio from any video as MP3, in your browser. Works with MP4, MOV, MKV and WebM. Free, no upload, no limits.',
    steps: ['Choose a video (MP4, MOV, MKV or WebM).', 'Pick the MP3 quality.', 'Press Convert and download the MP3.'],
    faq: [{ q: 'Which videos work?', a: 'MP4, MOV, MKV, WebM and MPEG-TS videos. The sound track is decoded and saved as MP3; the picture is left out. AVI files can’t be opened yet.' }],
    related: ['mp4-to-mp3', 'mov-to-mp4', 'convert-video-and-audio'],
  }),
  page({
    slug: 'mov-to-mp4', from: 'MOV', to: 'mp4', accept: VIDEO, nav: 'MOV to MP4',
    title: 'MOV to MP4 Converter Free, No Upload, No Limits | Unupload',
    description: 'Convert MOV videos from iPhone or Mac to MP4 in your browser. Often instant with no quality loss. Free, no upload, no file size limit.',
    steps: ['Choose a MOV video, for example from an iPhone.', 'Leave the quality on Same as original, or make it smaller.', 'Press Convert and download the MP4.'],
    faq: [{ q: 'Will it lose quality?', a: 'Usually not. iPhone and Mac MOV files mostly contain H.264 or HEVC video that can be copied straight into an MP4, which is fast and lossless. If it has to be re-encoded, “Same as original” keeps the resolution.' }],
    related: ['mkv-to-mp4', 'webm-to-mp4', 'convert-video-and-audio'],
  }),
  page({
    slug: 'mkv-to-mp4', from: 'MKV', to: 'mp4', accept: VIDEO, nav: 'MKV to MP4',
    title: 'MKV to MP4 Converter Free, No Upload, No Limits | Unupload',
    description: 'Convert MKV to MP4 in your browser so it plays on phones, TVs and editors. Often instant with no quality loss. Free, no upload, no limits.',
    steps: ['Choose an MKV video.', 'Leave the quality on Same as original, or make it smaller.', 'Press Convert and download the MP4.'],
    faq: [{ q: 'Are subtitles and extra audio tracks kept?', a: 'The main video and audio track are converted. Extra audio languages and subtitle tracks inside the MKV are not carried over yet.' }],
    related: ['mov-to-mp4', 'webm-to-mp4', 'convert-video-and-audio'],
  }),
  page({
    slug: 'webm-to-mp4', from: 'WebM', to: 'mp4', accept: VIDEO, nav: 'WebM to MP4',
    title: 'WebM to MP4 Converter Free, No Upload, No Limits | Unupload',
    description: 'Convert WebM to MP4 in your browser for iPhone, WhatsApp and video editors. Free, no upload, no signup, no file size limit.',
    steps: ['Choose a WebM video, such as a screen recording.', 'Pick the quality: Same as original keeps the resolution.', 'Press Convert and download the MP4.'],
    faq: [{ q: 'Why does WebM to MP4 take a while?', a: 'WebM uses VP8, VP9 or AV1 video, which MP4 players expect as H.264, so the video is re-encoded on your device. A recent computer converts faster than real time.' }],
    related: ['mp4-to-webm', 'mov-to-mp4', 'convert-video-and-audio'],
  }),
  page({
    slug: 'mp4-to-webm', from: 'MP4', to: 'webm', accept: VIDEO, nav: 'MP4 to WebM',
    title: 'MP4 to WebM Converter Free, No Upload, No Limits | Unupload',
    description: 'Convert MP4 to WebM in your browser for websites and smaller files. Free, no upload, no signup, no file size limit.',
    steps: ['Choose an MP4 video.', 'Pick the quality: 720p is a good size for websites.', 'Press Convert and download the WebM.'],
    faq: [{ q: 'Why use WebM?', a: 'WebM is an open format made for the web. Every modern browser plays it, and its VP9 video is often smaller than H.264 at the same quality.' }],
    related: ['webm-to-mp4', 'mp4-to-mp3', 'convert-video-and-audio'],
  }),
  page({
    slug: 'wav-to-mp3', from: 'WAV', to: 'mp3', accept: ANY, nav: 'WAV to MP3',
    title: 'WAV to MP3 Converter Free, No Upload, No Limits | Unupload',
    description: 'Convert WAV to MP3 in your browser at 128, 192 or 320 kbps. Free, no upload, no signup, no file size limit.',
    steps: ['Choose a WAV file.', 'Pick the MP3 quality: 320 kbps for music, 128 kbps for speech.', 'Press Convert and download the MP3.'],
    faq: [{ q: 'How much smaller is the MP3?', a: 'A CD-quality WAV uses about 10 MB per minute. As a 192 kbps MP3 it is about 1.4 MB per minute, roughly seven times smaller.' }],
    related: ['flac-to-mp3', 'mp3-to-wav', 'convert-video-and-audio'],
  }),
  page({
    slug: 'm4a-to-mp3', from: 'M4A', to: 'mp3', accept: ANY, nav: 'M4A to MP3',
    title: 'M4A to MP3 Converter Free, No Upload, No Limits | Unupload',
    description: 'Convert M4A voice memos and music to MP3 in your browser. Free, no upload, no signup, no file size limit.',
    steps: ['Choose an M4A file, such as an iPhone voice memo.', 'Pick the MP3 quality.', 'Press Convert and download the MP3.'],
    faq: [{ q: 'Does it work with iPhone voice memos?', a: 'Yes. Voice memos are M4A files with AAC audio. Share the memo to Files, then choose it here. 128 kbps is plenty for speech.' }],
    related: ['wav-to-mp3', 'transcribe-audio-to-text', 'convert-video-and-audio'],
  }),
  page({
    slug: 'flac-to-mp3', from: 'FLAC', to: 'mp3', accept: ANY, nav: 'FLAC to MP3',
    title: 'FLAC to MP3 Converter Free, No Upload, No Limits | Unupload',
    description: 'Convert lossless FLAC music to MP3 in your browser, up to 320 kbps. Free, no upload, no signup, no file size limit.',
    steps: ['Choose a FLAC file.', 'Pick 320 kbps to keep music sounding its best.', 'Press Convert and download the MP3.'],
    faq: [{ q: 'Will I hear a difference?', a: 'At 320 kbps most people cannot tell an MP3 from the FLAC original on ordinary headphones or speakers, and the file is about a third of the size.' }],
    related: ['wav-to-mp3', 'mp3-to-wav', 'convert-video-and-audio'],
  }),
  page({
    slug: 'mp3-to-wav', from: 'MP3', to: 'wav', accept: ANY, nav: 'MP3 to WAV',
    title: 'MP3 to WAV Converter Free, No Upload, No Limits | Unupload',
    description: 'Convert MP3 to WAV in your browser for editors, DJ software and CDs. Free, no upload, no signup, no file size limit.',
    steps: ['Choose an MP3 file.', 'Press Convert: WAV needs no quality setting.', 'Download the WAV.'],
    faq: [{ q: 'Does WAV improve the sound?', a: 'No. WAV stores the MP3’s sound without further loss, which editors and some hardware need, but it cannot bring back detail the MP3 already removed.' }],
    related: ['wav-to-mp3', 'flac-to-mp3', 'convert-video-and-audio'],
  }),
];
