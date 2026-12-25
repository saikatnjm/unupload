import { toolShell } from '../core/ui';
import { scratchName, saving, tidy } from '../core/scratch';
import { saveBlob, baseName } from '../core/download';
import { fmtMB, fmtDuration } from '../core/eta';
import { AUDIO_ONLY, type Target } from '../data/convert';
import type { OutMsg } from '../workers/convert.worker';

const root = document.querySelector<HTMLElement>('[data-tool]')!;
const fmt = root.querySelector<HTMLSelectElement>('[data-to]');
const vq = root.querySelector<HTMLLabelElement>('[data-vq]')!, aq = root.querySelector<HTMLLabelElement>('[data-aq]')!;
const out = document.querySelector<HTMLElement>('[data-out]')!;
const meta = out.querySelector<HTMLElement>('[data-meta]')!, dl = out.querySelector<HTMLButtonElement>('[data-dl]')!;
const target = () => (fmt?.value ?? root.dataset.to) as Target;
let worker: Worker | null = null, result: File | null = null, name = 'file', stop: ((e: Error) => void) | null = null;

// Show only the quality menu that applies: resolution for video, bitrate for MP3, none for WAV/FLAC/OGG.
const sync = () => { const t = target(); vq.hidden = AUDIO_ONLY.includes(t); aq.hidden = t !== 'mp3'; };
fmt?.addEventListener('change', sync); sync();

const cancel = () => { worker?.terminate(); worker = null; stop?.(new Error('cancel')); stop = null; };
tidy();
toolShell(async (r) => {
  out.hidden = true; result = null;
  if (!navigator.storage?.getDirectory) throw new Error('unsupported');
  const to = target();
  r.status('Converting');
  cancel();
  const w = (worker = new Worker(new URL('../workers/convert.worker.ts', import.meta.url), { type: 'module' }));
  const m = await new Promise<Extract<OutMsg, { type: 'done' }>>((ok, no) => {
    stop = no;
    w.onerror = (e) => no(new Error(e.message || 'worker crashed'));
    w.onmessage = (e: MessageEvent<OutMsg>) => {
      const d = e.data;
      if (d.type === 'progress') r.progress(d.value);
      else if (d.type === 'done') ok(d);
      else if (d.type === 'error') no(new Error(d.message));
    };
    w.postMessage({
      file: r.file, to, outName: scratchName(to),
      height: Number(vq.querySelector('select')!.value) || null, kbps: Number(aq.querySelector('select')!.value),
    });
  });
  cancel();
  result = m.file; name = `${baseName(r.file)}.${to}`; // the menu may change before the download
  dl.textContent = `Download ${to.toUpperCase()}`;
  meta.textContent = `${fmtMB(r.file.size)} → ${fmtMB(m.file.size)} in ${fmtDuration(m.ms / 1000)}`;
  out.hidden = false;
}, () => { cancel(); tidy(true); });

dl.addEventListener('click', () => { if (result) { saving(); saveBlob(result, name); }; });
