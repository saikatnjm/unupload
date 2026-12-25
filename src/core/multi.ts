// Wires the ToolShell markup for tools that take several files: a list, one run over all of them, a download per file or one ZIP.
import { dropzone } from './dropzone';
import { Eta, fmtDuration, fmtSize } from './eta';
import { friendlyError } from './errors';
import { saveBlob } from './download';
import { take } from './handoff';

export interface Made { blob: Blob; name: string; note?: string; warn?: boolean; thumb?: Blob } // warn: the note needs attention (for example a missed target)
export interface Ctx { status(label: string): void; progress(v: number): void } // v: 0..1 for the current file (or the whole run with `all`)
interface Options {
  accepts(f: File): boolean;
  wrong: string;                                     // "isn’t a PDF"
  each?(f: File, c: Ctx): Promise<Made>;             // one result per file…
  all?(f: File[], c: Ctx): Promise<Made>;            // …or one result from all files, in order
  min?: number;                                      // fewest files needed
  cancel(): void;
  check?(): void;                                    // throws when an option is not valid
  zip?: string;                                      // name of the ZIP
}
interface Row { file: File; el: HTMLLIElement; made?: Made; key?: string }

const btn = (cls: string, text: string, label: string) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = cls; b.textContent = text; b.title = label; b.setAttribute('aria-label', label);
  return b;
};

export function multiShell(o: Options) {
  const root = document.querySelector<HTMLElement>('[data-tool]')!;
  const $ = <T extends HTMLElement>(k: string) => root.querySelector<T>(`[data-${k}]`)!;
  const drop = $('drop'), panel = $('opts'), list = $('list'), status = $('status'), err = $('err'), start = $<HTMLButtonElement>('start');
  const bar = $('bar'), label = $('label'), out = $('out'), meta = $('meta'), dl = $<HTMLButtonElement>('dlall');
  const ordered = !!o.all, min = o.min ?? 1;
  let rows: Row[] = [], busy = false, stopped = false, joined: Made | null = null;
  const eta = new Eta();
  const fail = (m: string) => { err.textContent = m; err.hidden = !m; };
  // Results are kept while the options stay the same, so adding a file doesn't redo the others.
  const key = () => [...root.querySelectorAll<HTMLSelectElement | HTMLInputElement>('.opts select,.opts input')].map((e) => e.value).join('|');

  const info = (r: Row) => {
    const i = r.el.querySelector<HTMLElement>('.info')!, m = r.made, d = r.el.querySelector<HTMLElement>('.get')!;
    i.textContent = m ? `${fmtSize(r.file.size)} → ${fmtSize(m.blob.size)}${m.note ? ' · ' + m.note : ''}` : fmtSize(r.file.size);
    i.classList.toggle('bad', !!m?.warn);
    d.hidden = !m;
    r.el.querySelector('img')?.remove();
    if (m?.thumb) {
      const p = new Image(), url = URL.createObjectURL(m.thumb);
      p.alt = ''; p.onload = p.onerror = () => URL.revokeObjectURL(url); p.src = url;
      r.el.prepend(p);
    }
  };
  const sync = () => {
    drop.hidden = rows.length > 0; panel.hidden = !rows.length;
    start.disabled = busy || rows.length < min;
    panel.classList.toggle('busy', busy);
    // Options stay put during a run, or half the files would use the old ones and half the new.
    root.querySelectorAll<HTMLSelectElement | HTMLInputElement>('.opts select,.opts input').forEach((e) => { e.disabled = busy; });
    const done = rows.filter((r) => r.made);
    if (ordered) {
      rows.forEach((r, i) => { r.el.querySelector<HTMLButtonElement>('.up')!.disabled = !i; r.el.querySelector<HTMLButtonElement>('.down')!.disabled = i === rows.length - 1; });
      out.hidden = busy || !joined;
      if (joined) { meta.textContent = [`${rows.length} files, ${fmtSize(joined.blob.size)}`, joined.note].filter(Boolean).join(' · '); }
      return;
    }
    out.hidden = busy || done.length < 2; // one result: its own Download button is enough
    const was = done.reduce((a, r) => a + r.file.size, 0), now = done.reduce((a, r) => a + r.made!.blob.size, 0);
    meta.textContent = `${done.length} files: ${fmtSize(was)} → ${fmtSize(now)}`;
  };
  const reset = () => { joined = null; };
  const move = (r: Row, to: number) => {
    if (busy || to < 0 || to >= rows.length) return;
    rows.splice(rows.indexOf(r), 1); rows.splice(to, 0, r);
    list.replaceChildren(...rows.map((x) => x.el)); reset(); sync();
  };

  const add = (files: File[]) => {
    if (busy) return;
    const ok = files.filter(o.accepts), bad = files.filter((f) => !o.accepts(f));
    fail(bad.length ? `${bad.length === 1 ? `${bad[0].name} ${o.wrong}` : `${bad.length} files were left out: each one ${o.wrong}`}.` : '');
    for (const file of ok) {
      const el = document.createElement('li'), text = document.createElement('div'), n = document.createElement('span'), i = document.createElement('span');
      n.className = 'n'; n.textContent = file.name; i.className = 'info'; text.className = 'text'; text.append(n, i);
      const r: Row = { file, el };
      const get = btn('btn ghost get', 'Download', `Download ${file.name}`), x = btn('x', '×', `Remove ${file.name}`);
      get.addEventListener('click', () => r.made && saveBlob(r.made.blob, r.made.name));
      x.addEventListener('click', () => { 
        if (busy) return;
        const at = rows.indexOf(r);
        rows = rows.filter((q) => q !== r); el.remove(); reset(); fail(''); sync();
        // Keep the keyboard where it was: the next file, or the file picker when the list is empty.
        (rows.length ? rows[Math.min(at, rows.length - 1)].el.querySelector<HTMLElement>('.x:last-child')! : drop).focus();
      });
      el.append(text);
      if (ordered) {
        const up = btn('x up', '↑', `Move ${file.name} up`), down = btn('x down', '↓', `Move ${file.name} down`);
        up.addEventListener('click', () => { move(r, rows.indexOf(r) - 1); (up.disabled ? down : up).focus(); });
        down.addEventListener('click', () => { move(r, rows.indexOf(r) + 1); (down.disabled ? up : down).focus(); });
        el.append(up, down);
        el.draggable = true;
        el.addEventListener('dragstart', (e) => { dragged = r; el.classList.add('drag'); e.dataTransfer!.effectAllowed = 'move'; e.dataTransfer!.setData('text/plain', ''); });
        el.addEventListener('dragend', () => { dragged = null; el.classList.remove('drag'); });
        el.addEventListener('dragover', (e) => { if (dragged) { e.preventDefault(); if (dragged !== r) move(dragged, rows.indexOf(r)); } });
        el.addEventListener('drop', (e) => { if (dragged) e.preventDefault(); });
      }
      el.append(get, x);
      rows.push(r); list.append(el); info(r); get.hidden = true;
    }
    if (ok.length) reset();
    sync();
    if (!rows.length && bad.length) { panel.hidden = false; panel.classList.add('empty'); drop.hidden = false; } else panel.classList.remove('empty');
  };
  let dragged: Row | null = null;

  dropzone(drop, root.dataset.accept!, add, true);
  $('add').addEventListener('click', () => { if (!busy) drop.querySelector('input')!.click(); });
  // Files dropped on the list are added to it.
  panel.addEventListener('dragover', (e) => { if (!dragged && e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  panel.addEventListener('drop', (e) => { if (!dragged && e.dataTransfer?.files.length) { e.preventDefault(); add([...e.dataTransfer.files]); } });
  document.addEventListener('paste', (e) => { const fs = [...(e.clipboardData?.files ?? [])]; if (fs.length) { e.preventDefault(); add(fs); } }); // a copied screenshot or file
  take().then((f) => f.length && add(f)); // files picked on the home page

  start.addEventListener('click', async () => {
    if (busy || rows.length < min) return;
    fail('');
    try { o.check?.(); } catch (e) { return fail(friendlyError(e)); }
    busy = true; stopped = false; reset(); eta.reset(); bar.style.width = '0'; label.textContent = ''; status.hidden = false; sync();
    const k = key();
    let todo = rows.filter((r) => !r.made || r.key !== k);
    if (!todo.length) todo = [...rows]; // asked again on purpose
    else for (const r of todo) if (r.made) { r.made = undefined; info(r); } // made with other options: never mix those into the ZIP
    let at = 0, text = '';
    const n = ordered ? 1 : todo.length;
    const show = (v: number) => {
      const f = (at + v) / n, left = eta.update(f);
      bar.style.width = `${Math.round(f * 100)}%`;
      label.textContent = `${text}${n > 1 ? ` ${at + 1} of ${n}` : ''} ${Math.round(f * 100)}%${left != null ? ' · ' + fmtDuration(left) + ' left' : ''}`;
    };
    const ctx: Ctx = { status: (l) => { text = l; show(0); }, progress: show };
    try {
      if (o.all) joined = await o.all(rows.map((r) => r.file), ctx);
      else for (const r of todo) {
        r.made = undefined; r.key = k; info(r);
        try { r.made = await o.each!(r.file, ctx); info(r); }
        catch (e) {
          if (stopped) break;
          console.error(e);
          const i = r.el.querySelector<HTMLElement>('.info')!;
          i.textContent = friendlyError(e); i.classList.add('bad');
        }
        at++;
      }
    } catch (e) {
      if (!stopped) { console.error(e); fail(`${(e as any)?.file ? (e as any).file + ': ' : ''}${friendlyError(e)}`); }
    } finally { busy = false; status.hidden = true; sync(); }
  });
  $('cancel').addEventListener('click', () => { stopped = true; o.cancel(); });

  dl.addEventListener('click', async () => {
    if (joined) return saveBlob(joined.blob, joined.name);
    dl.disabled = true;
    try {
      const { zipFiles } = await import('./zip');
      saveBlob(await zipFiles(rows.filter((r) => r.made).map((r) => r.made!)), o.zip ?? 'unupload.zip');
    } catch (e) { fail(friendlyError(e)); } finally { dl.disabled = false; }
  });
  return { root };
}

/** One worker, one job at a time. `stop` ends the job by ending the worker. */
export function jobRunner<In, Done>(spawn: () => Worker) {
  let worker: Worker | null = null, no: ((e: Error) => void) | null = null;
  const stop = () => { worker?.terminate(); worker = null; no?.(new Error('cancel')); no = null; };
  const run = (msg: In, c: Ctx) => new Promise<Done>((ok, reject) => {
    const w = (worker ??= spawn());
    no = reject;
    w.onerror = (e) => { reject(new Error(e.message || 'worker crashed')); stop(); };
    w.onmessage = ({ data: m }) => {
      if (m.type === 'progress') c.progress(m.value);
      else if (m.type === 'done') ok(m);
      else reject(Object.assign(new Error(m.message), { file: m.file }));
    };
    w.postMessage(msg);
  });
  return { run, stop };
}
