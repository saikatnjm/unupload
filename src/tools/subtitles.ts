import { toolShell } from '../core/ui';
import { scratchName, saving, tidy } from '../core/scratch';
import { transcribe, cancel as cancelAsr, type Segment } from '../core/whisper-client';
import { detectBackend } from '../core/device';
import { toCues, toSRT, toVTT, parseSRT, unreadable } from '../core/captions';
import { saveBlob, baseName } from '../core/download';
import { fmtMB } from '../core/eta';
import { readyIn } from './results';
import type { BurnOut } from '../workers/burn.worker';

const out = document.querySelector<HTMLElement>('[data-out]')!;
const video = out.querySelector('video')!;
const editor = out.querySelector('textarea')!;
const meta = out.querySelector<HTMLElement>('[data-meta]')!;
let file: File | null = null, name = 'video', trackUrl = '', burner: Worker | null = null;

const burnBtn = out.querySelector<HTMLButtonElement>('[data-dl="burn"]')!;
const cues = (): Segment[] => parseSRT(editor.value);
function refreshTrack() {
  if (trackUrl) URL.revokeObjectURL(trackUrl);
  trackUrl = URL.createObjectURL(new Blob([toVTT(cues())], { type: 'text/vtt' }));
  video.querySelector('track')?.remove();
  const t = Object.assign(document.createElement('track'), { kind: 'subtitles', label: 'Subtitles', default: true, src: trackUrl });
  video.append(t);
  t.track.mode = 'showing';
}
editor.addEventListener('change', () => {
  refreshTrack();
  const bad = unreadable(editor.value);
  meta.textContent = bad ? `${bad} subtitle${bad > 1 ? 's' : ''} can’t be read and will be left out. Each needs a line like 00:00:01,000 --> 00:00:03,000 with the text below it.` : '';
});

const shell = toolShell(async (r) => {
  file = r.file; name = baseName(r.file);
  const all: Segment[] = [], before = editor.value;
  editor.value = ''; meta.textContent = '';
  burnBtn.disabled = true; // not before every subtitle is there
  const res = await transcribe(r.file, r.size, r.language, await detectBackend(), {
    phase: (p) => r.status(p === 'download' ? 'Downloading AI model (once)' : p === 'decode' ? 'Reading audio' : 'Generating subtitles'),
    progress: (v, l, t) => r.progress(v, l && t ? `${fmtMB(l)} of ${fmtMB(t)}` : undefined),
    segments: (s) => { all.push(...s); editor.value = toSRT(toCues(all)); out.hidden = false; },
  }).catch((e) => {
    // Stopped or failed: give back what was there before, or say that the new text is only a part.
    if (before) editor.value = before;
    out.hidden = !editor.value;
    refreshTrack();
    meta.textContent = before ? '' : 'Stopped early: these subtitles are not complete.';
    throw e;
  }).finally(() => { burnBtn.disabled = false; });
  editor.value = toSRT(toCues(res.segments));
  out.hidden = false;
  refreshTrack();
  meta.textContent = res.segments.length ? readyIn(res.ms, res.backend, res.duration, res.language) : 'No speech found in this video.';
}, () => { cancelAsr(); if (burner) { endBurn(); tidy(true); } }, (f) => {
  file = f; name = baseName(f);
  out.hidden = true; editor.value = ''; video.querySelector('track')?.remove(); // nothing left from the previous video
  if (video.src) URL.revokeObjectURL(video.src);
  video.src = URL.createObjectURL(f);
});

tidy();
let endBurn = () => {};
function burn(run: typeof shell.run) {
  if (!file) return;
  const saveAs = `${name}-subtitled.mp4`;
  if (!navigator.storage?.getDirectory) { // OPFS; sync access itself only exists inside workers
    shell.fail(new Error('unsupported')); return;
  }
  burnBtn.disabled = true; shell.lock(true);
  run.status('Burning subtitles into video');
  burner = new Worker(new URL('../workers/burn.worker.ts', import.meta.url), { type: 'module' });
  const done = () => { burnBtn.disabled = false; shell.lock(false); burner?.terminate(); burner = null; };
  endBurn = done;
  burner.onerror = (e) => { shell.fail(new Error(e.message || 'worker crashed')); done(); };
  burner.onmessage = (e: MessageEvent<BurnOut>) => {
    const m = e.data;
    if (m.type === 'progress') run.progress(m.value);
    if (m.type === 'done') { saving(); saveBlob(m.file, saveAs); meta.textContent = `Video ready in ${Math.round(m.ms / 1000)} s`; done(); }
    if (m.type === 'error') { shell.fail(new Error(m.message)); done(); }
  };
  burner.postMessage({ file, cues: cues(), outName: scratchName('mp4') });
}

out.addEventListener('click', (e) => {
  const kind = (e.target as HTMLElement).closest<HTMLElement>('[data-dl]')?.dataset.dl;
  if (kind === 'srt') saveBlob(new Blob([toSRT(cues())], { type: 'text/plain' }), `${name}.srt`);
  if (kind === 'vtt') saveBlob(new Blob([toVTT(cues())], { type: 'text/vtt' }), `${name}.vtt`);
  if (kind === 'burn') burn(shell.run);
});
