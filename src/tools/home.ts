// Home page: one drop zone. Photo → background remover; video or audio → ask which tool.
import { dropzone } from '../core/dropzone';
import { give } from '../core/handoff';

const drop = document.querySelector<HTMLElement>('[data-drop]')!;
const choose = document.querySelector<HTMLElement>('[data-choose]')!;
const err = document.querySelector<HTMLElement>('[data-err]')!;
let file: File | null = null;

const go = async (slug: string) => { if (file) { await give(file).catch(() => {}); location.href = `/${slug}?f`; } };

dropzone(drop, 'image/*,audio/*,video/*,.m4a,.flac,.mkv,.mov', (f) => {
  file = f; err.hidden = true;
  const t = f.type || '', ext = f.name.split('.').pop()!.toLowerCase();
  if (t.startsWith('image/')) return go('remove-background-from-photo');
  const video = t.startsWith('video/') || ['mkv', 'mov', 'mp4', 'webm'].includes(ext);
  if (video || t.startsWith('audio/') || ['mp3', 'wav', 'm4a', 'flac', 'ogg', 'opus', 'aac'].includes(ext)) {
    choose.querySelector('b')!.textContent = f.name;
    for (const b of choose.querySelectorAll<HTMLElement>('[data-for]')) b.hidden = b.dataset.for !== (video ? 'video' : 'audio');
    drop.hidden = true; choose.hidden = false; return;
  }
  err.textContent = 'This file type isn’t supported yet. Try a photo, a song or a video.'; err.hidden = false;
});
choose.addEventListener('click', (e) => {
  const slug = (e.target as HTMLElement).closest<HTMLElement>('[data-go]')?.dataset.go;
  if (slug) go(slug);
  if ((e.target as HTMLElement).closest('[data-back]')) { choose.hidden = true; drop.hidden = false; }
});
