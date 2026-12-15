import { toolShell } from '../core/ui';
import { removeBackground, cancel, type Result } from '../core/bg-client';
import { saveBlob, baseName } from '../core/download';
import { fmtMB, fmtDuration } from '../core/eta';

const out = document.querySelector<HTMLElement>('[data-out]')!;
const view = out.querySelector<HTMLImageElement>('[data-view]')!;
const flip = out.querySelector<HTMLButtonElement>('[data-flip]')!;
const meta = out.querySelector<HTMLElement>('[data-meta]')!;
let res: Result | null = null, name = 'photo', cutUrl = '', origUrl = '';

const shell = toolShell(async (r) => {
  name = baseName(r.file);
  out.hidden = true;
  URL.revokeObjectURL(cutUrl); URL.revokeObjectURL(origUrl);
  origUrl = URL.createObjectURL(r.file);
  res = await removeBackground(r.file, {
    phase: (p) => r.status(p === 'download' ? 'Downloading AI model (once)' : 'Removing background'),
    progress: (v, l, t) => r.progress(v, l && t ? `${fmtMB(l)} of ${fmtMB(t)}` : undefined),
  });
  cutUrl = URL.createObjectURL(res.png);
  view.src = cutUrl; view.classList.add('cut'); flip.textContent = 'Show original';
  meta.textContent = `${res.width} × ${res.height} in ${fmtDuration(res.ms / 1000)}`;
  out.hidden = false;
}, cancel, () => queueMicrotask(() => shell.root.querySelector<HTMLButtonElement>('[data-start]')!.click())); // photos are quick: start right away

flip.addEventListener('click', () => {
  const showCut = !view.classList.contains('cut');
  view.src = showCut ? cutUrl : origUrl; view.classList.toggle('cut', showCut);
  flip.textContent = showCut ? 'Show original' : 'Show result';
});

out.addEventListener('click', async (e) => {
  const kind = (e.target as HTMLElement).closest<HTMLElement>('[data-dl]')?.dataset.dl;
  if (!res || !kind) return;
  if (kind === 'png') return saveBlob(res.png, `${name} (no background).png`);
  // JPG has no transparency: flatten onto white.
  const bmp = await createImageBitmap(res.png);
  const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0);
  saveBlob(await c.convertToBlob({ type: 'image/jpeg', quality: 0.92 }), `${name} (white background).jpg`);
});
