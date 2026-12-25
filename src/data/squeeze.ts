// PDF tools and the video compressor.
import type { Tool } from './tools';

const PDF = 'application/pdf,.pdf';
const PRIVACY = { q: 'Are my files uploaded?', a: 'No. The work happens in your browser, on your device. Your PDFs are never sent to a server, which matters for contracts, bank statements and ID papers. There is no AI model to download.' };
const LOCKED = { q: 'Does it work with password-protected PDFs?', a: 'No. Remove the protection in your PDF reader first, then try again. The page tells you which file is protected.' };
const VIDEO_PRIVACY = { q: 'Are my videos uploaded?', a: 'No. Your browser compresses the video on your device. Nothing is sent to a server, so there is no upload wait and no file size limit from us.' };

const video = (t: Pick<Tool, 'slug' | 'nav' | 'title' | 'description' | 'h1' | 'steps' | 'faq' | 'related'> & Partial<Tool>): Tool => ({
  key: 'video-compress', group: 'media', icon: 'video-small', lead: 'Free. No upload, no watermark, no signup.',
  sample: { file: 'Under 25 MB', lines: [['In', 'birthday.mov'], ['Out', 'birthday (compressed).mp4']] },
  ui: { accept: 'video/*,.mkv,.mov,.webm,.ts', action: 'Compress', pick: 'Choose a video' }, ...t,
});
const LIMIT = { q: 'How does the size limit work?', a: 'The page works out how much data per second fits in the size you pick. If that is too little for the original resolution, it lowers the resolution, because a smaller sharp picture looks better than a large blurry one. If the first try comes out too big, it encodes again.' };
const TOO_LONG = { q: 'Can any video fit in any size?', a: 'No. A long video in a small file would be unwatchable, so the page says so and asks for a larger size. As a rough guide, 25 MB holds about 4 minutes at 480p.' };

export const SQUEEZE: Tool[] = [
  video({
    slug: 'compress-video', nav: 'Compress video', hub: { title: 'By format' },
    title: 'Compress Video to an Exact Size Free, No Upload | Unupload',
    description: 'Make a video smaller in your browser: under 25 MB for email, 10 MB, 50 MB or any size. MP4, MOV, MKV and WebM. No upload, no watermark, no signup.',
    h1: 'Compress video',
    steps: ['Choose a video (MP4, MOV, MKV or WebM).', 'Pick the size to stay under, such as 25 MB.', 'Press Compress, check the result and download it.'],
    faq: [VIDEO_PRIVACY, LIMIT,
      { q: 'Which size should I pick for email?', a: 'Many email services stop at about 25 MB, and some count the message after the file is encoded for sending, which adds about a third. If a 25 MB video is refused, pick 18 MB.' },
      TOO_LONG,
      { q: 'Why won’t my iPhone video open?', a: 'Newer iPhones record in HEVC, and some browsers can’t decode it. If the page says so, try Safari or another device. On the iPhone, Settings, Camera, Formats, Most Compatible records in H.264 instead.' },
      { q: 'How long does it take?', a: 'It depends on your device and the length of the video, because every frame is encoded again. The page shows the time left.' }],
    related: ['convert-video-and-audio', 'add-subtitles-to-video', 'compress-image'],
  }),
  video({
    slug: 'compress-mp4', nav: 'Compress MP4', listed: false,
    title: 'Compress MP4 Free: Pick the File Size, No Upload | Unupload',
    description: 'Compress MP4 files in your browser to 10 MB, 25 MB, 50 MB or any size you type. Free, no upload, no watermark, no signup.',
    h1: 'Compress MP4',
    steps: ['Choose an MP4 video.', 'Pick the size to stay under, or Good quality for a smaller file with no exact limit.', 'Press Compress and download the new MP4.'],
    faq: [VIDEO_PRIVACY,
      { q: 'Is the result still an MP4?', a: 'Yes, in Chrome and Edge: an MP4 with H.264 video and AAC sound, which plays almost everywhere. A browser that can’t create H.264 makes a WebM instead, and the page says so.' },
      LIMIT, TOO_LONG],
    related: ['compress-video', 'mp4-to-mp3', 'mp4-to-webm'],
  }),
  {
    slug: 'merge-pdf', key: 'pdf-merge', group: 'pdf', icon: 'merge', nav: 'Merge PDF',
    title: 'Merge PDF Files Free, No Upload, No Limits | Unupload',
    description: 'Combine PDF files into one in your browser. Drag to reorder, keep links and bookmarks. Free, no upload, no signup, no watermark, no page limit.',
    h1: 'Merge PDF files', lead: 'Free. No upload, no signup, no page limit.',
    steps: ['Choose two or more PDF files.', 'Put them in order: drag them, or use the arrows.', 'Press Merge and download the combined PDF.'],
    sample: { file: 'merged.pdf', lines: [['1', 'cover-letter.pdf'], ['2', 'resume.pdf'], ['3', 'certificates.pdf']] },
    faq: [PRIVACY,
      { q: 'Does merging change the quality?', a: 'No. Pages are copied as they are, so text stays selectable and pictures keep their quality. Pages of different sizes keep their own size.' },
      { q: 'Are links, bookmarks and forms kept?', a: 'Yes. Links inside a file still work, form fields can still be filled in, and each file gets its own bookmark. Files attached inside a PDF are not carried over, and digital signatures can’t stay valid, because the document has changed.' },
      { q: 'How many files can I combine?', a: 'There is no limit from us. Everything is held in your device’s memory, so hundreds of megabytes may be too much for a phone.' }, LOCKED],
    related: ['compress-pdf', 'compress-image'],
    ui: { accept: PDF, action: 'Merge', pick: 'Choose PDF files' },
  },
  {
    slug: 'compress-pdf', key: 'pdf-compress', group: 'pdf', icon: 'file-small', nav: 'Compress PDF',
    title: 'Compress PDF Free, Text Stays Selectable, No Upload | Unupload',
    description: 'Make PDF files smaller in your browser by recompressing the pictures inside. Text stays sharp and selectable. Free, no upload, no signup, many files at once.',
    h1: 'Compress PDF', lead: 'Free. No upload, no signup, no page limit.',
    steps: ['Choose one or more PDF files.', 'Pick Good quality, Smallest file, or a size to stay under.', 'Press Compress and download the smaller PDF.'],
    sample: { file: 'scan.pdf', lines: [['Pictures', 'Made smaller'], ['Text', 'Sharp and selectable, as before']] },
    faq: [PRIVACY,
      { q: 'How does it make a PDF smaller?', a: 'It recompresses the pictures inside the PDF and removes leftovers that nothing uses. Text, fonts and drawings are not touched, so words stay sharp and you can still select and search them.' },
      { q: 'Why did my PDF hardly get smaller?', a: 'It is mostly text, or its pictures were already small. Some tools shrink such files by turning whole pages into pictures, which makes the text blurry. This one doesn’t.' },
      { q: 'Can I get it under an exact size, like 1 MB?', a: 'Pick or type a size and the page finds the gentlest setting that fits. If the pictures can’t get it that small, it tells you and gives you the smallest version it could make.' },
      { q: 'Which pictures are left alone?', a: 'Pure black-and-white scans, print (CMYK) pictures, JPEG 2000 pictures and a few rare kinds stay as they are, because changing them could spoil the colours or make them larger.' }, LOCKED],
    related: ['merge-pdf', 'compress-image'],
    ui: { accept: PDF, action: 'Compress', pick: 'Choose PDF files' },
  },
];
