// Wires the ToolShell markup: pick file → choose options → run with progress, cancel and errors.
import { dropzone } from './dropzone';
import { Eta, fmtDuration, fmtMB } from './eta';
import { friendlyError } from './errors';
import { isPhone } from './device';
import { WHISPER, isCached, type WhisperSize } from './models';
import { take } from './handoff';

export interface Run {
  file: File;
  size: WhisperSize;
  language: string | null;
  status(label: string, reset?: boolean): void;
  progress(v: number, extra?: string): void;
}

export function toolShell(onRun: (r: Run) => Promise<void>, onCancel: () => void, onFile?: (f: File) => void) {
  const root = document.querySelector<HTMLElement>('[data-tool]')!;
  const $ = <T extends HTMLElement>(k: string) => root.querySelector<T>(`[data-${k}]`)!;
  const $$ = <T extends HTMLElement>(k: string) => root.querySelector<T>(`[data-${k}]`); // optional parts
  const drop = $('drop'), fileRow = $('file'), opts = $('opts'), status = $('status'), err = $('err');
  const model = $$<HTMLSelectElement>('model'), lang = $$<HTMLSelectElement>('lang'), start = $<HTMLButtonElement>('start');
  const bar = $('bar'), label = $('label');
  let file: File | null = null, busy = false, phase = '';
  const eta = new Eta();

  const def: WhisperSize = isPhone() ? 'tiny' : 'base';
  const fill = async () => {
    if (!model) return; // tools without a Whisper model menu
    const keep = (model.value || def) as WhisperSize; // keep the person's choice when refreshing "ready" labels
    model.innerHTML = '';
    for (const [k, m] of Object.entries(WHISPER) as [WhisperSize, (typeof WHISPER)[WhisperSize]][]) {
      const cached = await isCached(k);
      model.add(new Option(`${m.label} · ${cached ? 'ready' : m.mb + ' MB download'} · ${m.note}`, k, false, k === keep));
    }
  };
  fill();

  const show = (el: HTMLElement, on: boolean) => (el.hidden = !on);
  const setFile = (f: File) => {
    if (busy) return;
    file = f;
    $('name').textContent = `${f.name} · ${fmtMB(f.size)}`;
    show(drop, false); show(fileRow, true); show(opts, true); show(err, false);
    onFile?.(f);
  };
  dropzone(drop, root.dataset.accept!, ([f]) => setFile(f));
  take().then(([f]) => f && setFile(f)); // a file picked on the home page
  $('change').addEventListener('click', () => { if (!busy) drop.querySelector('input')!.click(); });

  const run: Omit<Run, 'file' | 'size' | 'language'> = {
    status(l, reset = true) { phase = l; if (reset) { eta.reset(); bar.style.width = '0'; } label.textContent = l; },
    progress(v, extra) {
      bar.style.width = `${Math.round(v * 100)}%`;
      const left = eta.update(v);
      label.textContent = `${phase} ${Math.round(v * 100)}%${extra ? ' · ' + extra : ''}${left != null ? ' · ' + fmtDuration(left) + ' left' : ''}`;
    },
  };

  start.addEventListener('click', async () => {
    if (!file || busy) return;
    busy = true; start.disabled = true; show(err, false); show(status, true);
    try {
      await onRun({ file, size: (model?.value || def) as WhisperSize, language: lang?.value || null, ...run });
      fill();
    } catch (e) {
      if (/cancel/.test(String((e as any)?.message))) return;
      err.textContent = friendlyError(e);
      console.error(e);
      show(err, true);
    } finally {
      busy = false; start.disabled = false; show(status, false);
    }
  });
  $('cancel').addEventListener('click', () => onCancel());

  return { run, root, lock(on: boolean) { busy = on; start.disabled = on; show(status, on); }, fail(e: unknown) { console.error(e); err.textContent = friendlyError(e); show(err, true); } };
}
