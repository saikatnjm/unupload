// Home page: one drop zone. Works out what the files are, then asks which tool to use.
import { dropzone } from '../core/dropzone';
import { give } from '../core/handoff';
import { isAudio, isHeic, isImage, isPdf, isVideo } from '../core/kind';

const drop = document.querySelector<HTMLElement>('[data-drop]')!;
const choose = document.querySelector<HTMLElement>('[data-choose]')!;
const err = document.querySelector<HTMLElement>('[data-err]')!;
let files: File[] = [];

const go = async (slug: string) => { if (files.length) { await give(files).catch(() => {}); location.href = `/${slug}?f`; } };

/** Which buttons fit these files (data-for in index.astro), or a message. */
function kind(fs: File[]): { kind?: string; why?: string } {
  if (fs.every(isImage)) return { kind: fs.every(isHeic) ? 'heic' : fs.length > 1 ? 'images' : 'image' };
  if (fs.every(isPdf)) return { kind: fs.length > 1 ? 'pdfs' : 'pdf' };
  if (fs.length > 1) return { why: 'Pick several photos, several PDFs, or one song or video at a time.' };
  if (isVideo(fs[0])) return { kind: 'video' };
  if (isAudio(fs[0])) return { kind: 'audio' };
  return { why: 'This file type isn’t supported yet. Try a photo, a PDF, a song or a video.' };
}

dropzone(drop, 'image/*,audio/*,video/*,application/pdf,.pdf,.heic,.heif,.m4a,.flac,.mkv,.mov', (fs) => {
  const k = kind(fs);
  err.hidden = !k.why; err.textContent = k.why ?? '';
  if (!k.kind) return;
  files = fs;
  choose.querySelector('b')!.textContent = fs.length > 1 ? `${fs.length} files` : fs[0].name;
  for (const b of choose.querySelectorAll<HTMLElement>('[data-for]')) b.hidden = !b.dataset.for!.split(' ').includes(k.kind);
  drop.hidden = true; choose.hidden = false;
}, true);
choose.addEventListener('click', (e) => {
  const slug = (e.target as HTMLElement).closest<HTMLElement>('[data-go]')?.dataset.go;
  if (slug) go(slug);
  if ((e.target as HTMLElement).closest('[data-back]')) { choose.hidden = true; drop.hidden = false; }
});
