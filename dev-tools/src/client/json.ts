import type { Explained } from '../core/json-parse.ts';
import type { Mode, Row } from '../core/json-view.ts';
import { $, GONE, Rpc, copy, el, excerpt, flash, latest, num, onRadio, radio, save, size } from './ui.ts';
import { VList } from './vlist.ts';

declare const JSON_WORKER: string;
interface Label { id: number; path: string; value: string }
type Loaded = { ok: true; ms: number; chars: number; values: number; depth: number; rows: number; note: string; bom: boolean; lines: number; big: Label[]; bigTotal: number; dup: Label[]; dupTotal: number } | { ok: false; error: Explained; empty: boolean; lines: boolean };
interface Spot { id: number; row: number; total: number }

const BIG = 1_000_000; // characters: above this the text box itself would make the page slow
const input = $<HTMLTextAreaElement>('#in'), held = $('#held'), box = $('#tree'), mini = $('#mini'), msg = $('#msg'), status = $('#status');
const find = $<HTMLInputElement>('#find'), hitText = $('#hits');
const rpc = new Rpc(JSON_WORKER);
let timer = 0, ready = false, total = 0, sel = -1, selRow = -1, hits = 0, hit = -1, name = 'data', big: string | File | null = null, run = 0, job: Promise<void> = Promise.resolve(), lines = false;

const indent = () => ({ '2': '  ', '4': '    ', tab: '\t' })[$<HTMLSelectElement>('#indent').value]!;
const view = () => radio('view') as Mode | 'min';

/** Line numbers and fold marks would be read out as part of every line. */
const quiet = (e: HTMLElement) => { e.setAttribute('aria-hidden', 'true'); return e; };
const list = new VList<Row>(box, (a, b) => rpc.call<Row[]>('rows', [a, b]), (r, i) => {
  const tree = view() === 'tree', row = el('div', 'row'), container = r.kind <= 2, foldable = container && r.count > 0 && !r.close;
  row.id = 'r' + i; row.dataset.id = String(r.id); row.dataset.row = String(i);
  if (r.close) row.setAttribute('aria-hidden', 'true');
  else {
    row.setAttribute('role', 'treeitem'); row.setAttribute('aria-level', String(r.depth + 1));
    // Only the lines on screen exist, so a screen reader cannot count the others itself.
    if (r.nth) row.setAttribute('aria-posinset', String(r.nth));
    row.setAttribute('aria-setsize', String(r.of));
    row.setAttribute('aria-selected', String(r.id === sel));
    if (foldable) row.setAttribute('aria-expanded', String(r.open));
  }
  if (r.id === sel && !r.close) row.classList.add('sel');
  if (r.hit) row.classList.add('hit');
  if (!tree) row.append(quiet(el('span', 'ln', String(r.line))));
  const unit = tree ? 3 : Math.max(2, indent().length === 1 ? 4 : indent().length);
  row.append(el('span', 'pad', ' '.repeat(Math.min(r.depth, 100) * unit)));
  if (foldable) { const b = el('span', r.open ? 'fold open' : 'fold'); b.title = 'Click to fold. Alt+click folds everything inside too.'; row.append(quiet(b)); } else row.append(el('span', 'fold none'));
  const [o, c] = r.kind === 1 ? '{}' : '[]', comma = r.comma && !tree ? ',' : '';
  if (r.close) { row.append(el('span', 'p', c + comma)); return row; }
  if (r.key !== null) row.append(el('span', 'k', tree ? r.key.slice(1, -1) : r.key), el('span', 'p', ': '));
  else if (tree && r.index >= 0) row.append(el('span', 'i', String(r.index)), el('span', 'p', ': '));
  if (container) {
    const n = `${num(r.count)} ${r.kind === 1 ? (r.count === 1 ? 'key' : 'keys') : r.count === 1 ? 'item' : 'items'}`;
    if (!r.count) row.append(el('span', 'p', o + c + comma));
    else if (tree) row.append(el('span', 'p', o + c + ' '), el('span', 'n', n));
    else if (r.open) row.append(el('span', 'p', o));
    else row.append(el('span', 'p', o + '…' + c + comma + ' '), el('span', 'n', n));
  } else {
    row.append(el('span', 'v' + r.kind, r.value));
    if (r.more) row.append(el('span', 'n', ` … ${num(r.more)} more characters`));
    if (comma) row.append(el('span', 'p', comma));
  }
  if (r.warn) row.append(' ', el('span', 'w', r.warn));
  return row;
});

function setReady(on: boolean): void {
  ready = on;
  document.querySelectorAll<HTMLButtonElement>('[data-need]').forEach((b) => { b.disabled = !on; });
  find.disabled = !on;
  if (!on) { sel = selRow = -1; hits = 0; hit = -1; hitText.textContent = ''; showPath(); total = 0; void list.setTotal(0); mini.textContent = ''; }
}
function showError(e: Explained, jsonl: boolean): void {
  const asLines = el('button', 'main', 'Read as JSON Lines');
  asLines.type = 'button';
  asLines.onclick = () => { lines = true; void load(big ?? input.value, true); box.focus(); };
  const line = excerpt(e.before, el('mark', '', e.at), e.after);
  const go = el('button', '', 'Go to this place');
  go.type = 'button';
  go.onclick = () => {
    input.focus(); input.setSelectionRange(e.pos, Math.min(input.value.length, e.pos + 1));
    const lh = parseFloat(getComputedStyle(input).lineHeight);
    input.scrollTop = Math.max(0, (e.line - 1) * lh - input.clientHeight / 2);
  };
  msg.replaceChildren(el('div', 'bad', el('h2', '', e.title), el('p', 'at', `Line ${num(e.line)}, column ${num(e.col)}`), line, el('p', '', e.help), el('p', 'acts', ...(jsonl ? [asLines, ' '] : []), ...(big ? [] : [go]))));
}
function notice(title: string, items: Label[], count: number): HTMLElement {
  const d = el('details', 'note'), ul = el('ul');
  for (const x of items) {
    const b = el('button', 'link', x.path); b.type = 'button';
    b.onclick = async () => { if (view() === 'min') setView('text'); await jump(await rpc.call<Spot>('reveal', x.id)); };
    ul.append(el('li', '', b, x.value ? ` ${x.value}` : ''));
  }
  if (count > items.length) ul.append(el('li', '', `and ${num(count - items.length)} more`));
  d.append(el('summary', '', title), ul);
  return d;
}

function load(src: string | File, keepLines = false): Promise<void> { clearTimeout(timer); timer = 0; return (job = read(src, keepLines)); }
/** Copy and Download wait for the text that is in the box now. */
const settled = () => latest(() => (timer ? load(input.value, lines) : job));
async function read(src: string | File, keepLines: boolean): Promise<void> {
  if (!keepLines) lines = false;
  const me = ++run;
  if (rpc.busy) rpc.reset();
  if (sel >= 0) { sel = selRow = -1; showPath(); } // a node number of the last document means nothing in the next
  if (typeof src === 'string' && !src.trim()) { setReady(false); msg.replaceChildren(); status.textContent = ''; return; }
  const slow = setTimeout(() => { status.textContent = 'Reading…'; }, 120);
  let r: Loaded;
  try { r = await rpc.call<Loaded>('load', { src, lines, sort: $<HTMLInputElement>('#sort').checked }); }
  catch (e) {
    if (me !== run) return;
    const m = (e as Error).message;
    setReady(false); status.textContent = '';
    msg.replaceChildren(el('div', 'bad', el('h2', '', 'Could not read this'), el('p', '', m === 'gone' ? GONE : m === 'crashed' || /memory|allocation|Invalid (array|string) length/i.test(m) ? 'The browser ran out of memory. Close other tabs or try a smaller file.' : m)));
    return;
  } finally { clearTimeout(slow); }
  if (me !== run) return;
  if (!r.ok) {
    setReady(false); status.textContent = '';
    if (r.empty) msg.replaceChildren(); else showError(r.error, r.lines);
    return;
  }
  sel = selRow = -1; hit = -1; hits = 0; showPath();
  setReady(true);
  status.replaceChildren(el('strong', '', 'Valid JSON'), ` ${num(r.values)} ${r.values === 1 ? 'value' : 'values'}, ${num(r.depth)} ${r.depth === 1 ? 'level' : 'levels'} deep, read in ${r.ms < 10 ? r.ms.toFixed(1) : num(Math.round(r.ms))} ms`);
  const notes: Node[] = [];
  if (r.bigTotal) notes.push(notice(`${num(r.bigTotal)} ${r.bigTotal === 1 ? 'number' : 'numbers'} JavaScript would change. Kept exactly here.`, r.big, r.bigTotal));
  if (r.dupTotal) notes.push(notice(`${num(r.dupTotal)} repeated ${r.dupTotal === 1 ? 'key' : 'keys'}. All are kept here, but most programs keep only the last one.`, r.dup, r.dupTotal));
  if (r.lines) notes.push(el('p', 'note', `Read as JSON Lines: ${num(r.lines)} values are shown as one list.`));
  if (r.bom) notes.push(el('p', 'note', 'The text starts with an invisible byte order mark. Some parsers reject it, so the output leaves it out.'));
  if (r.note) notes.push(el('p', 'note', r.note));
  msg.replaceChildren(...notes);
  total = r.rows;
  await showView();
  if (find.value) { if (view() === 'min') late = true; else await search(); }
}
let late = false; // a search leaves Minified, so it waits until the reader does


function setView(v: string): void { $<HTMLInputElement>(`input[name="view"][value="${v}"]`).checked = true; void showView(); }
async function showView(): Promise<void> {
  const v = view(), min = v === 'min';
  mini.hidden = !min; box.hidden = min; $('#pathbar').hidden = min;
  document.querySelectorAll<HTMLElement>('.treeonly').forEach((x) => { x.classList.toggle('off', min); });
  if (!ready) return;
  try { await fill(min); } catch (e) { if ((e as Error).message !== 'cancelled') throw e; } // a newer text took over
}
async function fill(min: boolean): Promise<void> {
  if (min) {
    const h = await rpc.call<{ text: string; cut: boolean }>('head', 20000);
    mini.replaceChildren(h.text, ...(h.cut ? [el('span', 'n', '\n\nThis is the start. Copy or Download gives you everything.')] : []));
  } else { total = await rpc.call<number>('mode', view()); await list.setTotal(total); if (sel >= 0) await jump(await rpc.call<Spot>('reveal', sel)); }
}
async function jump(s: Spot): Promise<void> {
  sel = s.id; selRow = s.row;
  if (s.total !== total) { total = s.total; await list.setTotal(total, true); }
  box.setAttribute('aria-activedescendant', 'r' + s.row);
  await list.show(s.row, true);
  showPath();
}
async function select(id: number, row: number): Promise<void> {
  sel = id; selRow = row;
  box.setAttribute('aria-activedescendant', 'r' + row);
  await list.show(row);
  showPath();
}
async function resized(n: number): Promise<void> { total = n; await list.setTotal(n, true); if (sel >= 0) { selRow = await rpc.call<number>('find', sel); if (selRow < 0) { sel = -1; showPath(); } } }
async function toggle(id: number, deep: boolean): Promise<void> { await resized(await rpc.call<number>('toggle', { id, deep })); }

function showPath(): void {
  const out = $('#path'), on = sel >= 0;
  $<HTMLButtonElement>('#copypath').disabled = $<HTMLButtonElement>('#copyvalue').disabled = !on;
  if (!on) { box.removeAttribute('aria-activedescendant'); out.textContent = 'Select a line to see its path'; out.classList.add('dim'); return; }
  void rpc.call<string>('path', { id: sel, style: $<HTMLSelectElement>('#style').value }).then((p) => { out.textContent = p.length > 2000 ? p.slice(0, 2000) + '…' : p || '(empty: the whole document)'; out.classList.remove('dim'); }, () => {});
}

async function search(): Promise<void> {
  if (!ready) return;
  const q = find.value;
  late = false; hits = await rpc.call<number>('search', { q, matchCase: $<HTMLInputElement>('#case').checked });
  hit = -1;
  if (hits) await step(1); else { hitText.textContent = q ? 'No matches' : ''; void list.render(); }
}
async function step(d: number): Promise<void> {
  if (!hits) return;
  if (view() === 'min') setView('text');
  hit = (hit + d + hits) % hits;
  hitText.textContent = `${num(hit + 1)} of ${num(hits)}`;
  await jump(await rpc.call<Spot>('hit', hit));
}

// ---- Input ----
function hold(src: string | File): void {
  big = src; input.hidden = true; held.hidden = false;
  const isFile = src instanceof File;
  held.firstElementChild!.textContent = isFile ? `${src.name}, ${size(src.size)}` : `Pasted text, ${num(src.length)} characters`;
  name = isFile ? src.name.replace(/\.[^.]*$/, '') : 'data';
  void load(src);
}
function clear(): void { big = null; input.hidden = false; held.hidden = true; input.value = ''; name = 'data'; void load(''); input.focus(); }
async function open(f: File): Promise<void> {
  // Small files go into the text box so they can be edited, but only when they are plain UTF-8.
  if (f.size <= BIG) {
    try {
      const t = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await f.arrayBuffer());
      big = null; input.hidden = false; held.hidden = true; input.value = t; name = f.name.replace(/\.[^.]*$/, '');
      void load(input.value); return;
    } catch { /* not UTF-8: the worker explains it */ }
  }
  hold(f);
}
input.addEventListener('input', () => {
  clearTimeout(timer);
  timer = window.setTimeout(() => void load(input.value, lines), input.value.length > 100000 ? 400 : 120);
});
input.addEventListener('paste', (e) => {
  const t = e.clipboardData?.getData('text/plain') ?? '';
  if (t.length + input.value.length > BIG) { e.preventDefault(); hold(input.value.slice(0, input.selectionStart) + t + input.value.slice(input.selectionEnd)); }
});
const file = $<HTMLInputElement>('#file');
$('#open').onclick = () => file.click();
file.onchange = () => { if (file.files?.[0]) void open(file.files[0]); file.value = ''; };
const drop = $('#drop');
const isFile = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files'); // dragged text keeps its normal behaviour
document.addEventListener('dragover', (e) => { if (!isFile(e)) return; e.preventDefault(); drop.classList.add('over'); });
document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) drop.classList.remove('over'); });
document.addEventListener('drop', (e) => { if (!isFile(e)) return; e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer?.files[0]; if (f) void open(f); });
$('#clear').onclick = clear;
$('#sample').onclick = () => {
  big = null; input.hidden = false; held.hidden = true; name = 'sample';
  input.value = '{"order":{"id":12345678901234567890,"total":49.90,"paid":true,"coupon":null},"customer":{"name":"Zoë","email":"zoe@example.com","email":"zoe@example.org"},"items":[{"sku":"A-100","qty":2},{"sku":"B-200","qty":1}],"tags":[]}';
  void load(input.value);
};

// ---- Output ----
onRadio('view', () => void showView().then(() => { if (late && find.value && view() !== 'min') return search(); }));
$('#indent').onchange = () => void list.render();
$('#sort').onchange = () => { if (big || input.value.trim()) void load(big ?? input.value, true); };
$('#expand').onclick = async () => { await resized(await rpc.call<number>('expand', Infinity)); $('#live').textContent = 'Everything is unfolded'; };
$('#collapse').onclick = async () => { await resized(await rpc.call<number>('expand', 1)); $('#live').textContent = 'Everything is folded'; };
const outIndent = () => (view() === 'min' ? '' : indent());
async function output(b: HTMLElement, f: () => Promise<void>): Promise<void> {
  await settled();
  if (!ready) { flash(b, 'Nothing to copy'); return; }
  try { await f(); } catch (e) { const m = (e as Error).message; flash(b, 'Failed'); status.textContent = /^Indenting/.test(m) ? m : 'The result is too large for this browser. Try Minified, or Download instead of Copy.'; }
}
$('#copy').onclick = (e) => { const b = e.currentTarget as HTMLElement; void output(b, async () => copy(b, await rpc.call<string>('output', { indent: outIndent(), blob: false }))); };
$('#download').onclick = (e) => { const b = e.currentTarget as HTMLElement; void output(b, async () => save(await rpc.call<Blob>('output', { indent: outIndent(), blob: true }), `${name}.${view() === 'min' ? 'min.' : ''}json`)); };
$('#style').onchange = showPath;
$('#copypath').onclick = (e) => void copy(e.currentTarget as HTMLElement, rpc.call<string>('path', { id: sel, style: $<HTMLSelectElement>('#style').value }));
$('#copyvalue').onclick = (e) => void copy(e.currentTarget as HTMLElement, rpc.call<string>('value', { id: sel, indent: indent(), plain: true }));

box.addEventListener('click', (e) => {
  const t = e.target as HTMLElement, row = t.closest<HTMLElement>('.row');
  if (!row) return;
  const id = Number(row.dataset.id);
  if (t.classList.contains('fold') && row.hasAttribute('aria-expanded')) void toggle(id, e.altKey);
  else if (!getSelection()?.toString()) void select(id, Number(row.dataset.row));
});
box.addEventListener('keydown', async (e) => {
  if (!ready || e.ctrlKey || e.metaKey) return;
  const go = async (r: number, d: number) => {
    // Closing brackets are not selectable: keep moving in the same direction.
    for (r = Math.max(0, Math.min(total - 1, r)); r >= 0 && r < total; r += d) { const [x] = await rpc.call<Row[]>('rows', [r, r + 1]); if (!x.close) return select(x.id, r); }
  };
  const k = e.key, cur = selRow;
  if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageDown', 'PageUp', 'Enter', ' ', '*'].includes(k)) return;
  e.preventDefault();
  if (k === 'ArrowDown') return go(cur + 1, 1);
  if (k === 'ArrowUp') return go(Math.max(0, cur - 1), -1);
  if (k === 'PageDown') return go(cur + list.page, -1);
  if (k === 'PageUp') return go(cur - list.page, 1);
  if (k === 'Home') return go(0, 1);
  if (k === 'End') return go(total - 1, -1);
  if (sel < 0) return;
  const [r] = await rpc.call<Row[]>('rows', [cur, cur + 1]), folds = r.kind <= 2 && r.count > 0;
  if (k === '*') { if (folds) await toggle(sel, true); }
  else if (k === 'Enter' || k === ' ') { if (folds) await toggle(sel, false); }
  else if (k === 'ArrowRight') { if (folds && !r.open) await toggle(sel, false); else if (folds) await go(cur + 1, 1); }
  else if (folds && r.open) await toggle(sel, false);
  else { const p = await rpc.call<number>('parent', sel); if (p >= 0) await jump(await rpc.call<Spot>('reveal', p)); }
});
// Coming in with the keyboard selects the first line, so there is something to read out.
box.addEventListener('focus', () => { if (ready && sel < 0 && box.matches(':focus-visible')) void rpc.call<Row[]>('rows', [0, 1]).then(([x]) => { if (x && sel < 0) return select(x.id, 0); }, () => {}); });
let ft = 0;
find.addEventListener('input', () => { clearTimeout(ft); ft = window.setTimeout(() => void search(), 150); });
find.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); void step(e.shiftKey ? -1 : 1); } });
$('#case').onchange = () => void search();
$('#next').onclick = () => void step(1);
$('#prev').onclick = () => void step(-1);

setReady(false);
void showView();
if (input.value) void load(input.value); // text the browser kept after a reload
