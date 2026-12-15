import { toolShell } from '../core/ui';
import { separate, cancel, type Result } from '../core/separate-client';
import { saveBlob, baseName } from '../core/download';
import { fmtMB, fmtDuration } from '../core/eta';

const out = document.querySelector<HTMLElement>('[data-out]')!;
const meta = out.querySelector<HTMLElement>('[data-meta]')!;
const players = { vocals: out.querySelector<HTMLAudioElement>('[data-play=vocals]')!, music: out.querySelector<HTMLAudioElement>('[data-play=music]')! };
let res: Result | null = null, name = 'song';

toolShell(async (r) => {
  name = baseName(r.file);
  out.hidden = true;
  for (const p of Object.values(players)) { if (p.src) URL.revokeObjectURL(p.src); p.removeAttribute('src'); }
  res = await separate(r.file, {
    phase: (p) => r.status(p === 'download' ? 'Downloading AI model (once)' : p === 'decode' ? 'Reading audio' : 'Separating vocals and music'),
    progress: (v, l, t) => r.progress(v, l && t ? `${fmtMB(l)} of ${fmtMB(t)}` : undefined),
  });
  players.vocals.src = URL.createObjectURL(res.vocals);
  players.music.src = URL.createObjectURL(res.music);
  meta.textContent = `${fmtDuration(res.duration)} of audio in ${fmtDuration(res.ms / 1000)} (${(res.duration / (res.ms / 1000)).toFixed(1)}× real time)`;
  out.hidden = false;
}, cancel);

out.addEventListener('click', (e) => {
  const kind = (e.target as HTMLElement).closest<HTMLElement>('[data-dl]')?.dataset.dl;
  if (!res || !kind) return;
  if (kind === 'music') saveBlob(res.music, `${name} (music).wav`);
  if (kind === 'vocals') saveBlob(res.vocals, `${name} (vocals).wav`);
});
