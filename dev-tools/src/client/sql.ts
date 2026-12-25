import { $, copy, el, excerpt, GONE, latest, num, Rpc, save } from './ui.ts';

declare const SQL_WORKER: string;
const input = $<HTMLTextAreaElement>('#in'), out = $('#out'), msg = $('#msg'), status = $('#status'), rpc = new Rpc(SQL_WORKER);
const val = (id: string) => $<HTMLSelectElement>('#' + id).value;
let text = '', run = 0, timer = 0, job: Promise<void> = Promise.resolve();

function explain(m: string): Node {
  const at = /at line (\d+) column (\d+)/.exec(m), near = /Unexpected "([\s\S]*?)" at line/.exec(m) ?? /at token: ([\s\S]*?) at line/.exec(m), cut = near?.[1] === '«EOF»';
  const lang = $<HTMLSelectElement>('#lang').selectedOptions[0].text;
  const kids: Node[] = [el('h2', '', 'Could not format this SQL')];
  if (at) {
    const line = Number(at[1]), col = Number(at[2]), pos = input.value.split('\n').slice(0, line - 1).reduce((a, l) => a + l.length + 1, 0) + col - 1;
    const src = input.value.split('\n')[line - 1] ?? '', a = Math.max(0, col - 61);
    kids.push(el('p', 'at', `Line ${num(line)}, column ${num(col)}`), excerpt(src.slice(a, col - 1), el('mark', '', src[col - 1] ?? ' '), src.slice(col, col + 60)));
    const go = el('button', '', 'Go to this place'); go.type = 'button';
    go.onclick = () => { input.focus(); input.setSelectionRange(pos, pos + 1); input.scrollTop = Math.max(0, (line - 1) * parseFloat(getComputedStyle(input).lineHeight) - input.clientHeight / 2); };
    kids.push(el('p', '', cut ? 'The SQL ends too early. A bracket, CASE or BETWEEN that was opened is not finished.' : `The formatter does not understand ${near ? `"${near[1].slice(0, 40)}"` : 'this'} here as ${lang}. Check for a missing quote or bracket, or choose another dialect.`), go);
  } else if (m === 'gone') kids.push(el('p', '', GONE));
  else kids.push(el('p', '', 'The formatter failed on this text. Check for a missing quote or bracket, or choose another dialect.'));
  return el('div', 'bad', ...kids);
}
/** Tries the other dialects on a short text and offers those that work. */
async function suggest(me: number, arg: { sql: string }): Promise<void> {
  if (arg.sql.length > 20000) return;
  const found = await rpc.call<string[]>('others', arg).catch(() => []);
  if (me !== run || !found.length) return;
  const sel = $<HTMLSelectElement>('#lang');
  msg.firstElementChild?.append(el('p', '', 'This text can be formatted as:'), el('div', 'tries', ...found.slice(0, 4).map((l) => {
    const b = el('button', '', [...sel.options].find((o) => o.value === l)!.text); b.type = 'button';
    b.onclick = () => { sel.value = l; void go(); sel.focus(); };
    return b;
  })));
}
async function format(): Promise<void> {
  const me = ++run, sql = input.value;
  if (rpc.busy) rpc.reset();
  const done = (t: string) => { text = t; out.textContent = t; document.querySelectorAll<HTMLButtonElement>('[data-need]').forEach((b) => { b.disabled = !t; }); };
  if (!sql.trim()) { done(''); msg.replaceChildren(); status.textContent = ''; return; }
  const arg = () => ({ sql, lang: val('lang'), keywordCase: val('case'), tabWidth: ind === 'tab' ? 4 : Number(ind), useTabs: ind === 'tab' });
  const slow = setTimeout(() => { status.textContent = 'Formatting…'; }, 200), ind = val('indent');
  try {
    const r = await rpc.call<{ out: string; same: boolean; ms: number }>('format', arg());
    if (me !== run) return;
    if (!r.same) void suggest(me, arg());
    done(r.out);
    status.replaceChildren(...(r.same ? [el('strong', '', 'Formatted'), ` in ${num(Math.round(r.ms))} ms. Checked: only spacing${val('case') === 'preserve' ? '' : ' and keyword case'} changed.`] : ['']));
    msg.replaceChildren(...(r.same ? [] : [el('div', 'bad', el('h2', '', 'Check this result before using it'), el('p', '', 'More than spacing may have changed. The dialect may be wrong, or the SQL may use syntax the formatter does not know.'))]));
  } catch (e) {
    if (me !== run) return;
    done(''); status.textContent = ''; msg.replaceChildren(explain((e as Error).message));
    if ((e as Error).message !== 'gone') void suggest(me, arg());
  } finally { clearTimeout(slow); }
}
const go = () => { clearTimeout(timer); timer = 0; return (job = format()); };
input.addEventListener('input', () => { clearTimeout(timer); timer = window.setTimeout(go, input.value.length > 20000 ? 600 : 200); });
/** Copy and Download wait for the text that is in the box now. */
const settled = async () => { await latest(() => (timer ? go() : job)); return text; };
for (const id of ['lang', 'case', 'indent']) $('#' + id).onchange = () => void go();
$('#copy').onclick = (e) => void copy(e.currentTarget as HTMLElement, settled());
$('#download').onclick = async () => { if (await settled()) save(new Blob([text], { type: 'application/sql' }), 'query.sql'); };
$('#clear').onclick = () => { input.value = ''; void go(); input.focus(); };
$('#sample').onclick = () => {
  input.value = "select c.id, c.name, count(*) as orders, sum(o.total) as spent -- all time\nfrom customers c left join orders o on o.customer_id = c.id and o.status <> 'cancelled'\nwhere c.created_at >= '2026-01-01' and (c.country = 'BD' or c.country = 'IN') group by c.id, c.name having sum(o.total) > 100 order by spent desc limit 20;";
  void go();
};
if (input.value) void go();
