// Photo tools: compressor, converter and HEIC. One engine (image.worker.ts), one page per search phrase.
import type { Tool } from './tools';

const PRIVACY = { q: 'Are my photos uploaded?', a: 'No. The work happens in your browser, on your device. Your photos are never sent to a server, and there is no AI model to download.' };
const MANY = { q: 'Can I do many photos at once?', a: 'Yes. Choose or drop as many as you like, then download them one by one or together as a ZIP. There is no limit on number or size; very large photos need enough free memory on your device.' };
const EXIF = { q: 'What happens to the location and camera details?', a: 'They are not copied into the new file, so the place and time a photo was taken are gone from it. A photo that is left as it is, because it was already small enough, keeps them.' };
const TARGET = { q: 'How does the size limit work?', a: 'The tool looks for the best quality that fits under the size you pick. If lower quality alone is not enough, it also makes the picture smaller, and tells you the new dimensions. 1 KB is counted as 1,000 bytes, so the file also passes forms that count 1,024.' };
const WHITE = { q: 'What happens to transparent parts?', a: 'JPG has no transparency, so transparent parts become white. Choose PNG or WebP to keep them.' };

const ANY = 'image/*,.heic,.heif,.avif';
const pick = 'Choose photos';

type Common = Pick<Tool, 'slug' | 'nav' | 'title' | 'description' | 'h1' | 'steps' | 'faq' | 'related' | 'sample'>;
const compress = (t: Common & Partial<Tool>, to?: string): Tool => ({
  key: 'img-compress', group: 'images', icon: 'photo-small', lead: 'Free. No upload, no signup, many photos at once.',
  ui: { accept: ANY, action: 'Compress', pick, to }, ...t,
});
interface Pair { from: string; to: 'PNG' | 'JPG' | 'WebP'; title: string; description: string; faq: { q: string; a: string }[]; related: string[]; accept?: string; step?: string }
const pair = (p: Pair, more: Partial<Tool> = {}): Tool => ({
  slug: `${p.from}-to-${p.to}`.toLowerCase(), key: 'img-convert', group: 'images', listed: false, icon: 'convert',
  nav: `${p.from} to ${p.to}`, title: p.title, description: p.description, h1: `Convert ${p.from} to ${p.to}`,
  lead: 'Free. No upload, no signup, many photos at once.',
  steps: [p.step ?? `Choose one or more ${p.from} pictures.`, 'Press Convert.', `Download each ${p.to}, or all of them as a ZIP.`],
  sample: { file: `${p.from} to ${p.to}`, lines: [['In', `photo.${p.from.toLowerCase()}`], ['Out', `photo.${p.to.toLowerCase()}`]] },
  faq: [PRIVACY, ...p.faq, MANY], related: p.related,
  ui: { accept: p.accept ?? ANY, action: 'Convert', pick, to: p.to.toLowerCase() }, ...more,
});

export const IMAGES: Tool[] = [
  compress({
    slug: 'compress-image', nav: 'Compress photos', hub: { title: 'By format' },
    title: 'Image Compressor: Compress Photos to an Exact Size, No Upload | Unupload',
    description: 'Free photo compressor that runs in your browser. Get JPG, PNG, WebP or HEIC photos under 20 KB, 50 KB, 100 KB, 200 KB, 1 MB or any size. No upload, no signup.',
    h1: 'Compress photos',
    steps: ['Choose one or more photos (JPG, PNG, WebP, AVIF or HEIC).', 'Pick a size to stay under, such as 100 KB, or leave it on Good quality.', 'Press Compress, then download each photo or a ZIP of all of them.'],
    sample: { file: 'Under 100 KB', lines: [['JPG', 'form-photo (compressed).jpg'], ['PNG', 'logo (compressed).png'], ['ZIP', 'compressed photos.zip']] },
    faq: [PRIVACY, TARGET,
      { q: 'Can I compress a photo to 20 KB or 50 KB for an online form?', a: 'Yes. Pick 20 KB or 50 KB, or type your own size. Small sizes work best on photos of one face or a signature; a detailed photo will also be made smaller in dimensions, so check that it still meets the form’s pixel rules.' },
      { q: 'Will I see a difference?', a: 'On Good quality, usually not at normal size. The smaller the limit, the softer the picture gets. For photos, JPG or WebP keeps more detail than PNG at the same file size.' },
      EXIF, MANY],
    related: ['convert-image', 'heic-to-jpg', 'compress-pdf'],
  }),
  compress({
    slug: 'compress-png', nav: 'Compress PNG', listed: false,
    title: 'Compress PNG Free, Transparency Kept, No Upload | Unupload',
    description: 'Make PNG files smaller in your browser and keep the transparent background. Pick an exact size or good quality. Free, no upload, many files at once.',
    h1: 'Compress PNG',
    steps: ['Choose one or more PNG files.', 'Leave the size on Good quality, or pick a limit such as 200 KB.', 'Press Compress and download the smaller PNGs.'],
    sample: { file: 'logo.png', lines: [['In', 'Millions of colours'], ['Out', 'Up to 256 colours, transparency kept']] },
    faq: [PRIVACY,
      { q: 'How does PNG compression work here?', a: 'The picture is redrawn with a palette of up to 256 well-chosen colours, including see-through ones. Logos, icons and screenshots usually look the same and get much smaller. Photos with soft gradients can show slight bands.' },
      { q: 'My PNG is a photo and still too big. What can I do?', a: 'Set the format to JPG or WebP. PNG is a poor fit for photos, so a photo kept as PNG has to lose a lot of dimensions to reach a small size.' },
      { q: 'Is the transparent background kept?', a: 'Yes, as long as the format stays PNG or WebP.' }, TARGET, MANY],
    related: ['compress-image', 'png-to-jpg', 'png-to-webp'],
  }),
  compress({
    slug: 'compress-jpeg', nav: 'Compress JPEG', listed: false,
    title: 'Compress JPEG and JPG to an Exact Size, No Upload | Unupload',
    description: 'Compress JPEG photos in your browser to 20 KB, 50 KB, 100 KB, 200 KB or any size you type. Free, no upload, no signup, many photos at once.',
    h1: 'Compress JPEG',
    steps: ['Choose one or more JPEG or JPG photos.', 'Pick the size to stay under, or type your own.', 'Press Compress and download the smaller JPGs.'],
    sample: { file: 'photo.jpg', lines: [['Size', 'Under 100 KB'], ['Out', 'photo (compressed).jpg']] },
    faq: [PRIVACY, TARGET,
      { q: 'Is JPEG the same as JPG?', a: 'Yes. They are two spellings of the same format, and forms that ask for one accept the other.' },
      { q: 'Should I compress the same photo twice?', a: 'It is better to start again from the original. Every time a JPEG is saved it loses a little detail.' }, EXIF, MANY],
    related: ['compress-image', 'heic-to-jpg', 'jpg-to-webp'],
  }, 'jpg'),
  {
    slug: 'convert-image', key: 'img-convert', group: 'images', icon: 'photo', nav: 'Convert photos', hub: { title: 'Popular conversions' },
    title: 'Image Converter: WebP, PNG, JPG, AVIF, HEIC, No Upload | Unupload',
    description: 'Free image converter that runs in your browser. Turn WebP, AVIF, HEIC, PNG, GIF and BMP into JPG, PNG or WebP. No upload, no signup, many files at once.',
    h1: 'Convert photos', lead: 'Free. No upload, no signup, many photos at once.',
    steps: ['Choose one or more pictures.', 'Pick JPG, PNG or WebP.', 'Press Convert, then download each one or a ZIP of all of them.'],
    sample: { file: 'Pick a format', lines: [['JPG', 'Opens everywhere'], ['PNG', 'No loss, keeps transparency'], ['WebP', 'Small, for websites']] },
    faq: [PRIVACY,
      { q: 'Which formats can I open?', a: 'JPG, PNG, WebP, AVIF, HEIC, GIF and BMP. SVG, TIFF and camera RAW files can’t be opened. You can save as JPG, PNG or WebP.' },
      { q: 'Which format should I pick?', a: 'JPG for photos you share or upload to forms, PNG for logos, screenshots and transparent pictures, and WebP for websites.' }, WHITE, EXIF, MANY],
    related: ['compress-image', 'heic-to-jpg', 'remove-background-from-photo'],
    ui: { accept: ANY, action: 'Convert', pick },
  },
  pair({
    from: 'HEIC', to: 'JPG', accept: '.heic,.heif,image/heic,image/heif', step: 'Choose one or more HEIC photos, for example from an iPhone.',
    title: 'HEIC to JPG Converter Free, No Upload, Many at Once | Unupload',
    description: 'Convert iPhone HEIC photos to JPG in your browser, at full size and many at once. Free, no upload, no signup, so private photos stay on your device.',
    faq: [
      { q: 'What is a HEIC file?', a: 'It is the format iPhones and iPads use for photos. It saves space, but many Windows programs, websites and forms can’t open it, while JPG opens everywhere.' },
      { q: 'Is the photo full size?', a: 'Yes. The JPG has the same dimensions as the HEIC, the right way up, saved at high quality. The JPG file is often larger than the HEIC, because HEIC packs photos tighter.' },
      { q: 'Does it download anything?', a: 'If your browser can’t open HEIC by itself, the page loads an open-source decoder (libheif, about 2 MB) once and runs it on your device. Your photos are not sent anywhere.' },
      { q: 'What about Live Photos?', a: 'You get the still picture. The short video next to it is a separate file.' }, EXIF],
    related: ['heic-to-png', 'compress-image', 'convert-image'],
  }, { listed: undefined, icon: 'phone-photo', sample: { file: 'IMG_0412.HEIC', lines: [['In', 'IMG_0412.HEIC'], ['Out', 'IMG_0412.jpg · same dimensions']] } }),
  pair({
    from: 'HEIC', to: 'PNG', accept: '.heic,.heif,image/heic,image/heif',
    title: 'HEIC to PNG Converter Free, No Upload, No Signup | Unupload',
    description: 'Convert HEIC photos from iPhone or iPad to PNG in your browser with no further quality loss. Free, no upload, many files at once.',
    faq: [
      { q: 'HEIC to PNG or to JPG?', a: 'PNG saves every pixel without further loss, which suits editing, but the file is several times larger. For sharing, forms and email, JPG is the better choice.' },
      { q: 'Does it download anything?', a: 'If your browser can’t open HEIC by itself, the page loads an open-source decoder (libheif, about 2 MB) once and runs it on your device.' }, EXIF],
    related: ['heic-to-jpg', 'compress-png', 'convert-image'],
  }),
  pair({
    from: 'WebP', to: 'PNG', title: 'WebP to PNG Converter Free, Transparency Kept, No Upload | Unupload',
    description: 'Convert WebP to PNG in your browser with no quality loss and the transparent background kept. Free, no upload, no signup, many files at once.',
    faq: [
      { q: 'Is transparency kept?', a: 'Yes. See-through parts of the WebP stay see-through in the PNG.' },
      { q: 'Why is the PNG bigger?', a: 'WebP squeezes pictures harder. PNG stores every pixel exactly, so the file grows, but nothing more is lost. To make it smaller, use Compress PNG afterwards.' },
      { q: 'What about animated WebP?', a: 'Only the first frame is saved, because a normal PNG is a still picture.' }],
    related: ['webp-to-jpg', 'compress-png', 'convert-image'],
  }),
  pair({
    from: 'WebP', to: 'JPG', title: 'WebP to JPG Converter Free, No Upload, Many at Once | Unupload',
    description: 'Convert WebP pictures saved from websites to JPG that opens everywhere. Runs in your browser. Free, no upload, no signup, many files at once.',
    faq: [
      { q: 'Why did my picture save as WebP?', a: 'Many websites serve WebP because it loads faster. Some older programs, printers and upload forms still don’t accept it, and JPG solves that.' }, WHITE,
      { q: 'Is quality lost?', a: 'A little, because JPG always compresses. It is saved at high quality, so you are unlikely to notice. Choose PNG if you need an exact copy.' }],
    related: ['webp-to-png', 'compress-jpeg', 'convert-image'],
  }),
  pair({
    from: 'PNG', to: 'JPG', title: 'PNG to JPG Converter Free, No Upload, No Limits | Unupload',
    description: 'Convert PNG to JPG in your browser to get much smaller photos. Free, no upload, no signup, many files at once.',
    faq: [WHITE,
      { q: 'When is JPG better than PNG?', a: 'For photos: a JPG is usually several times smaller. For logos, screenshots and text, PNG stays sharper and is often the smaller file too.' }],
    related: ['jpg-to-png', 'compress-jpeg', 'png-to-webp'],
  }),
  pair({
    from: 'JPG', to: 'PNG', title: 'JPG to PNG Converter Free, No Upload, No Limits | Unupload',
    description: 'Convert JPG to PNG in your browser for editing or for forms that ask for PNG. Free, no upload, no signup, many files at once.',
    faq: [
      { q: 'Will the background become transparent?', a: 'No. Changing the format keeps the picture as it is. For a photo of a person, use Remove background to get a transparent PNG.' },
      { q: 'Does PNG improve the quality?', a: 'No. It keeps what the JPG has without losing more, which helps if you plan to edit and save several times. The file will be larger.' }],
    related: ['remove-background-from-photo', 'png-to-jpg', 'compress-png'],
  }),
  pair({
    from: 'AVIF', to: 'JPG', title: 'AVIF to JPG Converter Free, No Upload, No Signup | Unupload',
    description: 'Convert AVIF pictures to JPG that opens in any program. Runs in your browser. Free, no upload, no signup, many files at once.',
    faq: [
      { q: 'What is AVIF?', a: 'A newer picture format that some websites use because the files are very small. Many photo programs and upload forms can’t open it yet.' }, WHITE,
      { q: 'My AVIF doesn’t open. Why?', a: 'The page uses your browser’s own AVIF support. Current versions of Chrome, Edge, Firefox and Safari have it; an old browser needs an update.' }],
    related: ['webp-to-jpg', 'heic-to-jpg', 'convert-image'],
  }),
  pair({
    from: 'PNG', to: 'WebP', title: 'PNG to WebP Converter Free, Transparency Kept, No Upload | Unupload',
    description: 'Convert PNG to WebP in your browser for faster websites. Transparency is kept. Free, no upload, no signup, many files at once.',
    faq: [
      { q: 'Is transparency kept?', a: 'Yes. WebP supports see-through parts, unlike JPG.' },
      { q: 'Does it work in Safari?', a: 'Safari can show WebP but may not be able to create it. If so, you get a clear message; use Chrome, Edge or Firefox instead.' }],
    related: ['jpg-to-webp', 'webp-to-png', 'compress-png'],
  }),
  pair({
    from: 'JPG', to: 'WebP', title: 'JPG to WebP Converter Free, No Upload, No Signup | Unupload',
    description: 'Convert JPG photos to WebP in your browser for smaller, faster web pages. Free, no upload, no signup, many files at once.',
    faq: [
      { q: 'Is WebP always smaller?', a: 'Usually, but not always. A JPG that was already squeezed hard can come out larger. The page shows both sizes, so you can compare.' },
      { q: 'Does it work in Safari?', a: 'Safari can show WebP but may not be able to create it. If so, you get a clear message; use Chrome, Edge or Firefox instead.' }],
    related: ['png-to-webp', 'webp-to-jpg', 'compress-jpeg'],
  }),
];
