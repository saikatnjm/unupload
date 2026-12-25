import type { Row } from '../core/diff.ts';
import type { Explained } from '../core/json-parse.ts';
import { $, GONE, Rpc, copy, el, excerpt, latest, num, onRadio, radio, size } from './ui.ts';
import { VList } from './vlist.ts';

declare const DIFF_WORKER: string;
type Side = 'left' | 'right';
type Result = { ok: true; rows: number; added: number; removed: number; ms: number } | { ok: false; side: Side; error: Explained };
const boxes = { left: $<HTMLTextAreaElement>('#left'), right: $<HTMLTextAreaElement>('#right') }, status = $('#status'), msg = $('#msg'), pane = $('#diff'), rpc = new Rpc(DIFF_WORKER);
interface Kind { name: string; breaks: string; bom: boolean }
const files: Record<Side, Kind | null> = { left: null, right: null }; // line breaks and byte order mark of opened files, which a text box drops
const BIG = 1_000_000, big: Record<Side, string | null> = { left: null, right: null }; // a text box with millions of characters freezes the page
const textOf = (side: Side) => big[side] ?? boxes[side].value;
function put(side: Side, t: string, what: string): void {
  t = t.replace(/\r\n?/g, '\n'); // as a text box does
  const box = boxes[side], large = t.length > BIG;
  big[side] = large ? t : null; box.readOnly = large; box.value = large ? '' : t;
  box.placeholder = large ? `${what}, ${num(t.length)} characters. It is kept in memory instead of this box, so the page stays fast. Clear or open another file to replace it.` : '';
}
let run = 0, timer = 0, current = -1, total = 0, job: Promise<void> = Promise.resolve();
const on = (id: string) => $<HTMLInputElement>('#' + id).checked;

/** Screen readers often skip a lone + or -, so they get a word instead. */
function sign(k: string): HTMLElement {
  const s = el('span', '', k); s.setAttribute('aria-hidden', 'true');
  return el('span', 'sign', s, ...(k === '+' ? [el('span', 'sr', 'Added: ')] : k === '-' ? [el('span', 'sr', 'Removed: ')] : []));
}
const list = new VList<Row>(pane, (a, b) => rpc.call<Row[]>('rows', [a, b]), (r, i) => {
  if (r.kind === '…') { const b = el('button', 'link', `Show ${num(r.hidden)} unchanged lines`); b.type = 'button'; b.onclick = async () => { const was = total; total = await rpc.call<number>('open', r.a); if (current > i) current += total - was; pane.focus({ preventScroll: true }); await list.setTotal(total, true); }; return el('div', 'row skipped', b); }
  const row = el('div', r.kind === '-' ? 'row del' : r.kind === '+' ? 'row add' : 'row');
  if (i === current) row.classList.add('here');
  row.append(el('span', 'ln', r.a ? String(r.a) : ''), el('span', 'ln', r.b ? String(r.b) : ''), sign(r.kind));
  const cut = 2000, t = r.text.slice(0, cut);
  let at = 0;
  for (const [s, e] of r.marks) { if (s >= cut) break; row.append(t.slice(at, s), el('mark', '', t.slice(s, e))); at = Math.min(e, cut); }
  row.append(t.slice(at));
  if (r.text.length > cut) row.append(el('span', 'n', ` … ${num(r.text.length - cut)} more characters`));
  return row;
});

async function load(): Promise<void> {
  const me = ++run, left = textOf('left'), right = textOf('right'), json = radio('kind') === 'json';
  if (rpc.busy) rpc.reset();
  const need = (yes: boolean) => document.querySelectorAll<HTMLButtonElement>('[data-need]').forEach((b) => { b.disabled = !yes; });
  if (!left.trim() || !right.trim()) { need(false); total = 0; msg.replaceChildren(); status.textContent = left.trim() || right.trim() ? 'Add the other text to compare.' : ''; await list.setTotal(0); return; }
  const slow = setTimeout(() => { status.textContent = 'Comparing…'; }, 150);
  let r: Result, count = 0;
  try { r = await rpc.call<Result>('load', { left, right, json, ignoreCase: on('nocase'), ignoreSpace: on('nospace') }); if (r.ok) count = await rpc.call<number>('all', on('full')); }
  catch (e) { if (me === run) { need(false); total = 0; void list.setTotal(0); status.textContent = (e as Error).message === 'gone' ? GONE : 'These texts are too large for this browser to compare.'; } return; }
  finally { clearTimeout(slow); }
  if (me !== run) return;
  current = -1;
  if (!r.ok) {
    need(false); total = 0; await list.setTotal(0); status.textContent = '';
    const x = r.error, box = boxes[r.side], go = el('button', '', 'Go to this place'); go.type = 'button';
    go.onclick = () => { box.focus(); box.setSelectionRange(x.pos, x.pos + 1); };
    msg.replaceChildren(el('div', 'bad', el('h2', '', `The ${r.side === 'left' ? 'first' : 'second'} text is not valid JSON`), el('p', 'at', `${x.title}. Line ${num(x.line)}, column ${num(x.col)}`), excerpt(x.before, el('mark', '', x.at), x.after), ...(big[r.side] === null ? [go] : [])));
    return;
  }
  const same = !r.added && !r.removed;
  const tail = !json && !on('nospace') && /\n$/.test(left) !== /\n$/.test(right) ? [el('p', 'note', `Only the ${/\n$/.test(left) ? 'first' : 'second'} text ends with a line break.`)] : [];
  const f = files.left, g = files.right, long = (k: Kind) => `${k.breaks} line breaks${k.bom ? ' and a byte order mark' : ''}`;
  if (!json && f && g) {
    if (f.bom !== g.bom || (f.breaks !== g.breaks && f.breaks !== 'no' && g.breaks !== 'no')) tail.push(el('p', 'note', `The files differ in a way the lines do not show. The first has ${long(f)}, the second ${long(g)}.`));
    else if (f.breaks === 'mixed' && g.breaks === 'mixed') tail.push(el('p', 'note', 'Both files mix different kinds of line breaks. Those are not compared here.'));
  }
  msg.replaceChildren(...tail, ...(json && !same ? [el('p', 'note', 'Both sides are shown with sorted keys and the same spacing, and a copied patch is for that version. Numbers are compared as written, so 1.0 and 1 differ.')] : []));
  status.replaceChildren(...(same ? [el('strong', '', tail.length ? 'All lines are the same' : on('nocase') || on('nospace') ? 'No differences with these options' : json ? 'Same data' : 'No differences')] : [el('strong', '', `${num(r.removed)} removed, ${num(r.added)} added`), ` ${r.removed + r.added === 1 ? 'line' : 'lines'}`]));
  need(!same);
  total = same ? 0 : count;
  await list.setTotal(total);
}
const go = () => { clearTimeout(timer); timer = 0; return (job = load()); };
const settled = () => latest(() => (timer ? go() : job));
for (const side of ['left', 'right'] as const) boxes[side].addEventListener('input', () => { files[side] = null; clearTimeout(timer); timer = window.setTimeout(go, textOf('left').length + textOf('right').length > 200000 ? 500 : 150); });
for (const side of ['left', 'right'] as const) boxes[side].addEventListener('paste', (e) => {
  const box = boxes[side], t = e.clipboardData?.getData('text/plain') ?? '';
  if (box.readOnly || t.length + box.value.length <= BIG) return;
  e.preventDefault(); files[side] = null; put(side, box.value.slice(0, box.selectionStart) + t + box.value.slice(box.selectionEnd), 'Pasted text'); void go();
});
onRadio('kind', () => void go());
for (const id of ['nocase', 'nospace']) $('#' + id).onchange = () => void go();
$('#full').onchange = async () => { if (!total) return; current = -1; total = await rpc.call<number>('all', on('full')); await list.setTotal(total); };
const step = async (d: number) => { if (!total) return; const i = await rpc.call<number>('change', { from: current < 0 ? (d > 0 ? -1 : 0) : current, step: d }); if (i >= 0) { current = i; await list.show(i, true); const [x] = await rpc.call<Row[]>('rows', [i, i + 1]); $('#live').textContent = `Line ${num(x.b || x.a)}, ${x.kind === '+' ? 'added' : 'removed'}: ${x.text.slice(0, 200)}`; } };
$('#next').onclick = () => void step(1);
$('#prev').onclick = () => void step(-1);
$('#copy').onclick = (e) => void copy(e.currentTarget as HTMLElement, settled().then(() => (total ? rpc.call<string>('patch', radio('kind') === 'text' ? files.left?.name ?? files.right?.name : undefined) : '')));
$('#swap').onclick = () => { const a = textOf('left'), b = textOf('right'), n = files.left?.name ?? 'Pasted text', m = files.right?.name ?? 'Pasted text'; put('left', b, m); put('right', a, n); [files.left, files.right] = [files.right, files.left]; void go(); };
$('#clear').onclick = () => { files.left = files.right = null; put('left', '', ''); put('right', '', ''); void go(); boxes.left.focus(); };
$('#sample').onclick = () => {
  files.left = files.right = null; put('left', '', ''); put('right', '', '');
  boxes.left.value = '{\n  "id": 9007199254740993,\n  "name": "Tea shop",\n  "open": true,\n  "tags": ["food", "drink"]\n}';
  boxes.right.value = '{\n  "name": "Tea house",\n  "id": 9007199254740992,\n  "tags": ["food", "drink", "wifi"],\n  "open": true\n}';
  $<HTMLInputElement>('input[value=json]').checked = true; void go();
};
async function open(f: File, side: 'left' | 'right'): Promise<void> {
  if (f.size > 20e6) { status.textContent = `This file is ${size(f.size)}. The limit is 20 MB.`; return; }
  let data: ArrayBuffer;
  try { data = await f.arrayBuffer(); } catch { status.textContent = `${f.name} could not be read. Is it a folder?`; return; }
  try {
    const t = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data), bom = t.charCodeAt(0) === 0xfeff, crlf = (t.match(/\r\n/g) ?? []).length, lf = (t.match(/\n/g) ?? []).length, cr = (t.match(/\r/g) ?? []).length;
    put(side, bom ? t.slice(1) : t, f.name);
    files[side] = { name: f.name, breaks: !lf && !cr ? 'no' : !cr ? 'LF' : cr === crlf && crlf === lf ? 'CR LF' : !lf ? 'CR' : 'mixed', bom };
    void go();
  } catch { status.textContent = `${f.name} is not UTF-8 text, so it was not opened.`; }
}
for (const side of ['left', 'right'] as const) {
  const file = $<HTMLInputElement>(`#file-${side}`), area = boxes[side].closest<HTMLElement>('.pane')!;
  $(`#open-${side}`).onclick = () => file.click();
  file.onchange = () => { if (file.files?.[0]) void open(file.files[0], side); file.value = ''; };
  area.addEventListener('drop', (e) => { const f = e.dataTransfer?.files[0]; if (f) { e.preventDefault(); e.stopPropagation(); void open(f, side); } });
}
for (const t of ['dragover', 'drop'] as const) document.addEventListener(t, (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
void go();
