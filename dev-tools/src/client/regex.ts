import { type Item, type Line, FLAGS, hints, literal } from '../core/regex.ts';
import { $, GONE, Rpc, copy, el, latest, num, onRadio, radio } from './ui.ts';
import { VList } from './vlist.ts';

declare const REGEX_WORKER: string;
interface Result { count: number; more: boolean; groups: number; lines: number; ms: number; preview: string; length: number }
const pattern = $<HTMLInputElement>('#expr'), text = $<HTMLTextAreaElement>('#in'), by = $<HTMLInputElement>('#by'), status = $('#status'), msg = $('#msg'), found = $('#found'), out = $('#out'), rpc = new Rpc(REGEX_WORKER);
const flag = (f: string) => $<HTMLInputElement>('#f-' + f);
let sticky = false, run = 0, timer = 0, current = -1, r: Result | null = null, job: Promise<void> = Promise.resolve();
const oneLine = (s: string) => s.replace(/\r/g, '␍').replace(/\n/g, '↵');

const list = new VList<Line | Item>(found, (a, b) => rpc.call(radio('view') === 'list' ? 'list' : 'lines', [a, b, current]), (x) => ('marks' in x ? line(x) : item(x)));
function line(x: Line): HTMLElement {
  const row = el('div', 'row', el('span', 'ln', String(x.no)));
  if (x.skip) row.append(el('span', 'n', `${num(x.skip)} characters … `));
  let at = 0;
  for (const [s, e, k] of x.marks) {
    row.append(x.text.slice(at, s), el('mark', `${k % 2 ? 'odd' : 'even'}${s === e ? ' empty' : ''}${k === current ? ' here' : ''}`, x.text.slice(s, e)));
    at = e;
  }
  row.append(x.text.slice(at));
  if (x.cut) row.append(el('span', 'n', ` … ${num(x.cut)} more characters`));
  return row;
}
function item(x: Item): HTMLElement {
  const long = x.length > (x.value?.length ?? 0) ? [el('span', 'n', ` … ${num(x.length)} characters`)] : [];
  const value = x.value === null ? el('span', 'n', 'not used in this match') : x.value === '' ? el('span', 'n', 'empty') : el('mark', x.match % 2 ? 'odd' : 'even', oneLine(x.value));
  return x.group ? el('div', 'row', el('span', 'ln wide', x.name ?? `group ${x.group}`), value, ...long) : el('div', 'row first', el('span', 'ln wide', num(x.match + 1)), value, ...long, el('span', 'n', `  line ${num(x.line)}, column ${num(x.col)}`));
}
async function load(limit = 3000): Promise<void> {
  const me = ++run, p = pattern.value, flags = [...FLAGS].filter((f) => flag(f).checked).join(''), view = radio('view');
  if (rpc.busy) rpc.reset();
  r = null; current = -1;
  const buttons = () => { $<HTMLButtonElement>('#copy').disabled = !r?.count; for (const id of ['#prev', '#next']) $<HTMLButtonElement>(id).disabled = !r?.count || view !== 'lines'; };
  const clear = () => { out.textContent = ''; buttons(); return list.setTotal(0); };
  $('#byrow').hidden = view !== 'replace'; found.hidden = view === 'replace'; out.hidden = view !== 'replace';
  pattern.removeAttribute('aria-invalid');
  if (!p) { status.textContent = ''; msg.replaceChildren(); await clear(); return; }
  const tips = [...hints(p, flags), ...(sticky ? ['The y flag (sticky) of the pasted pattern is not used here.'] : [])].map((h) => el('p', 'note', h));
  try { new RegExp(p, flags); }
  catch (e) {
    pattern.setAttribute('aria-invalid', 'true'); status.textContent = '';
    // Browsers repeat the whole pattern in the message. Only the reason is useful here.
    const why = (e as Error).message.replace(/^Invalid regular expression:\s*/i, '').replace(/^\/[\s\S]*\/[a-z]*:\s*/, '');
    msg.replaceChildren(el('div', 'bad', el('h2', '', 'This pattern is not valid'), el('p', '', why[0].toUpperCase() + why.slice(1) + (/[.!]$/.test(why) ? '' : '.')), ...tips)); await clear(); return;
  }
  let late = false, stop = 0;
  const slow = window.setTimeout(() => { if (me === run) status.textContent = 'Searching…'; }, 200);
  try {
    await rpc.call('ready'); // so that loading the worker does not count
    if (me !== run) return;
    stop = window.setTimeout(() => { late = true; rpc.reset(); }, limit);
    const got = await rpc.call<Result>('run', { pattern: p, flags, text: text.value, all: flag('g').checked, by: view === 'replace' ? by.value : null });
    if (me !== run) return;
    r = got;
  } catch (e) {
    if (me !== run) return;
    status.textContent = '';
    if (late) {
      const more = el('button', '', 'Try for 30 seconds'); more.type = 'button'; more.onclick = () => { job = load(30000); pattern.focus(); };
      msg.replaceChildren(el('div', 'bad', el('h2', '', `Stopped after ${limit / 1000} seconds`), el('p', '', 'The pattern may have to try a huge number of ways to match this text. That happens when repeats are nested or overlap, as in (a+)+$. In a real program it would hang in the same way.'), ...(limit < 30000 ? [more] : [])), ...tips);
    } else msg.replaceChildren(el('div', 'bad', el('p', '', (e as Error).message === 'gone' ? GONE : /call stack|recursion/i.test((e as Error).message) ? 'The browser ran out of room for this pattern on a text this long. A set such as [ab]* needs far less than (a|b)*.' : 'The result is too large for this browser.')));
    await clear(); return;
  } finally { clearTimeout(slow); clearTimeout(stop); }
  const x = r!, shown = view === 'replace' && x.length > x.preview.length ? [el('p', 'note', `Only the first ${num(x.preview.length)} characters are shown. Copy gives all ${num(x.length)}.`)] : [];
  msg.replaceChildren(...tips, ...shown);
  status.replaceChildren(x.count ? el('strong', '', `${x.more ? 'More than ' : ''}${num(x.count)} ${x.count === 1 ? 'match' : 'matches'}`) : 'No match', x.more ? '. Only these are listed.' : '');
  out.textContent = x.preview; buttons();
  if (view === 'replace') $<HTMLButtonElement>('#copy').disabled = !x.length;
  await list.setTotal(view === 'lines' ? (text.value ? x.lines : 0) : view === 'list' ? x.count * (x.groups + 1) : 0);
}
const go = () => { clearTimeout(timer); timer = 0; return (job = load()); };
const settled = () => latest(() => (timer ? go() : job));
const later = () => { clearTimeout(timer); timer = window.setTimeout(go, text.value.length > 200000 ? 400 : 120); };
for (const e of [pattern, text, by]) e.addEventListener('input', later);
pattern.addEventListener('input', () => { sticky = false; });
for (const f of 'g' + FLAGS) flag(f).onchange = () => { if (f === 'u' && flag('u').checked) flag('v').checked = false; if (f === 'v' && flag('v').checked) flag('u').checked = false; void go(); };
onRadio('view', () => void go());
// A pattern copied from code comes with slashes and flags.
pattern.addEventListener('paste', (e) => {
  const l = literal(e.clipboardData?.getData('text/plain') ?? '');
  if (!l || (pattern.value && !(pattern.selectionStart === 0 && pattern.selectionEnd === pattern.value.length))) return;
  e.preventDefault(); pattern.value = l.pattern; sticky = l.flags.includes('y');
  for (const f of 'g' + FLAGS) flag(f).checked = l.flags.includes(f);
  void go();
});
const step = async (d: number) => {
  await settled();
  if (!r?.count) return;
  current = current < 0 ? (d > 0 ? 0 : r.count - 1) : (current + d + r.count) % r.count;
  status.replaceChildren(el('strong', '', `Match ${num(current + 1)} of ${num(r.count)}`), r.more ? '. Only these are listed.' : '');
  await list.show(await rpc.call<number>('where', current), true);
  // Bring a match far to the right into view as well.
  const m = found.querySelector<HTMLElement>('mark.here');
  if (m) { const a = m.getBoundingClientRect(), b = found.getBoundingClientRect(); if (a.left < b.left || a.right > b.right) found.scrollLeft += a.left - b.left - b.width / 3; }
};
$('#next').onclick = () => void step(1);
$('#prev').onclick = () => void step(-1);
$('#copy').onclick = (e) => void copy(e.currentTarget as HTMLElement, settled().then(() => (r ? rpc.call<string>(radio('view') === 'replace' ? 'result' : 'matches') : '')));
$('#clear').onclick = () => { sticky = false; pattern.value = text.value = by.value = ''; void go(); pattern.focus(); };
$('#sample').onclick = () => {
  sticky = false;
  pattern.value = String.raw`(?<year>\d{4})-(?<month>\d\d)-(?<day>\d\d)(?: (\d\d:\d\d))?`; by.value = '$<day>/$<month>/$<year>';
  text.value = 'Order 1042 was placed on 2026-12-25 09:30.\nIt should arrive by 2026-12-29.\nInvoice 77 has no date.';
  for (const f of 'g' + FLAGS) flag(f).checked = f === 'g';
  void go();
};
void go();
