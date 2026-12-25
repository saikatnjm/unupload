import { toolShell } from '../core/ui';
import { transcribe, cancel, type Segment } from '../core/whisper-client';
import { detectBackend } from '../core/device';
import { toTXT, toSRT } from '../core/captions';
import { toDOCX } from '../core/docx';
import { saveBlob, baseName } from '../core/download';
import { fmtMB } from '../core/eta';
import { readyIn } from './results';

const out = document.querySelector<HTMLElement>('[data-out]')!;
const text = out.querySelector('textarea')!;
const meta = out.querySelector<HTMLElement>('[data-meta]')!;
let segs: Segment[] = [], name = 'transcript';

const shell = toolShell(async (r) => {
  name = baseName(r.file);
  segs = []; text.value = ''; out.hidden = false; meta.textContent = '';
  const backend = await detectBackend();
  const res = await transcribe(r.file, r.size, r.language, backend, {
    phase: (p) => r.status(p === 'download' ? 'Downloading AI model (once)' : p === 'decode' ? 'Reading audio' : 'Transcribing'),
    progress: (v, l, t) => r.progress(v, l && t ? `${fmtMB(l)} of ${fmtMB(t)}` : undefined),
    segments: (s) => { segs.push(...s); text.value = toTXT(segs); text.scrollTop = text.scrollHeight; },
  }).catch((e) => { out.hidden = !segs.length; meta.textContent = 'Stopped early: this text is not complete.'; throw e; });
  segs = res.segments;
  text.value = toTXT(segs);
  meta.textContent = segs.length ? readyIn(res.ms, res.backend, res.duration, res.language) : 'No speech found in this file.';
}, cancel);

out.addEventListener('click', (e) => {
  const kind = (e.target as HTMLElement).closest<HTMLElement>('[data-dl]')?.dataset.dl;
  if (!kind) return;
  // Edits in the text box win for TXT/DOCX; SRT keeps the timed segments.
  const body = text.value;
  if (kind === 'txt') saveBlob(new Blob([body], { type: 'text/plain' }), `${name}.txt`);
  if (kind === 'srt') saveBlob(new Blob([toSRT(segs)], { type: 'text/plain' }), `${name}.srt`);
  if (kind === 'docx') saveBlob(toDOCX(body.split(/\n{2,}/).map((p) => p.replace(/\n/g, ' '))), `${name}.docx`);
  if (kind === 'copy') navigator.clipboard.writeText(body).then(() => ((e.target as HTMLElement).textContent = 'Copied'));
});
void shell;
