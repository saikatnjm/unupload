import { toolShell } from '../core/ui';
import { scratchName, saving, tidy } from '../core/scratch';
import { sizePick } from '../core/size';
import { saveBlob, baseName } from '../core/download';
import { fmtSize, fmtDuration } from '../core/eta';
import type { InMsg, OutMsg } from '../workers/convert.worker';

const root = document.querySelector<HTMLElement>('[data-tool]')!;
const size = sizePick(root), vq = root.querySelector<HTMLSelectElement>('[data-vq] select')!;
const out = root.querySelector<HTMLElement>('[data-out]')!, view = out.querySelector('video')!;
const meta = out.querySelector<HTMLElement>('[data-meta]')!, dl = out.querySelector<HTMLButtonElement>('[data-dl]')!;
let worker: Worker | null = null, stop: ((e: Error) => void) | null = null, result: { blob: Blob; name: string } | null = null, url = '';
const cancel = () => { worker?.terminate(); worker = null; stop?.(new Error('cancel')); stop = null; };
const clear = () => { out.hidden = true; result = null; view.removeAttribute('src'); view.load(); URL.revokeObjectURL(url); };

toolShell(async (r) => {
  clear();
  if (!navigator.storage?.getDirectory) throw new Error('unsupported');
  const limit = size.bytes();
  r.status('Compressing');
  const w = (worker = new Worker(new URL('../workers/convert.worker.ts', import.meta.url), { type: 'module' }));
  const m = await new Promise<Extract<OutMsg, { type: 'done' }>>((ok, no) => {
    stop = no;
    w.onerror = (e) => no(new Error(e.message || 'worker crashed'));
    w.onmessage = ({ data: d }: MessageEvent<OutMsg>) => {
      if (d.type === 'progress') r.progress(d.value);
      else if (d.type === 'again') r.status('Slightly over the size, trying once more');
      else if (d.type === 'done') ok(d);
      else no(new Error(d.message));
    };
    w.postMessage({ file: r.file, squeeze: true, limit, height: Number(vq.value) || null, outName: scratchName('tmp') } satisfies InMsg);
  }).finally(() => { w.terminate(); stop = null; });
  const ext = m.to ?? 'mp4';
  // Files in private storage have no useful type: give the player one.
  const blob = m.kept ? r.file : m.file.slice(0, m.file.size, `video/${ext}`);
  result = { blob, name: m.kept ? r.file.name : `${baseName(r.file)} (compressed).${ext}` };
  url = URL.createObjectURL(blob); view.src = url;
  meta.textContent = m.kept
    ? `${fmtSize(r.file.size)} · ${limit ? 'already small enough, left as it is' : 'already well compressed, left as it is'}`
    : `${fmtSize(r.file.size)} → ${fmtSize(blob.size)} · ${m.width} × ${m.height} · in ${fmtDuration(m.ms / 1000)}${ext === 'webm' ? ' · your browser can’t make MP4, so this is WebM' : ''}`;
  dl.textContent = `Download ${m.kept ? 'video' : ext === 'webm' ? 'WebM' : 'MP4'}`;
  out.hidden = false;
}, () => { cancel(); tidy(true); }, clear);
tidy();

dl.addEventListener('click', () => { if (result) { saving(); saveBlob(result.blob, result.name); }; });
