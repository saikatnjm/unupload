import { type Cron, CronError, FIELDS, describe, nextRuns, parseCron } from '../core/cron.ts';
import { $, copy, el, fillZones } from './ui.ts';

const input = $<HTMLInputElement>('#expr'), zone = $<HTMLSelectElement>('#zone'), text = $('#text'), msg = $('#msg'), body = $('#runs'), cells = $('#cells');
fillZones(zone);

const two = (n: number) => String(n).padStart(2, '0');
const day = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const wall = (t: number) => `${day.format(t)}, ${two(new Date(t).getUTCHours())}:${two(new Date(t).getUTCMinutes())}`;
const offset = (ms: number) => { const m = Math.round(Math.abs(ms) / 60000); return `UTC${ms < 0 ? '-' : '+'}${two(Math.floor(m / 60))}:${two(m % 60)}`; };
const rel = new Intl.RelativeTimeFormat('en', { numeric: 'always' });
const inTime = (ms: number) => { const m = Math.round(ms / 60000); return m < 1 ? 'in under a minute' : m < 60 ? rel.format(m, 'minute') : m < 2880 ? rel.format(Math.round(m / 60), 'hour') : rel.format(Math.round(m / 1440), 'day'); };

let last = '';
/** Writes only real changes, so screen readers do not repeat the text every minute. */
function say(t: string, notes: Node[]): void {
  const now = t + notes.map((n) => n.textContent).join('|');
  if (now !== last) { last = now; text.textContent = t; msg.replaceChildren(...notes); }
}
function show(): void {
  let c: Cron;
  const parts = input.value.trim().split(/\s+/);
  const draw = (bad: number) => cells.replaceChildren(...FIELDS.map((f, i) => el('div', i === bad ? 'cell wrong' : 'cell', el('b', '', parts[0]?.startsWith('@') ? '·' : parts[i] || '?'), el('span', '', f.name))));
  try { c = parseCron(input.value); }
  catch (e) {
    if (!(e instanceof CronError)) throw e;
    draw(e.field); input.setAttribute('aria-invalid', 'true');
    say('', [el('div', 'bad', el('p', '', e.message))]); body.replaceChildren();
    return;
  }
  input.removeAttribute('aria-invalid'); draw(-1);
  const d = describe(c), now = Date.now(), tz = zone.value, free = c.fields[1][0] === '*', all = nextRuns(c, tz, now, 10), runs = free ? all.filter((r) => r.at !== null) : all;
  const notes = [...c.notes, ...d.cautions];
  // Debian and Ubuntu cron treat a job as fixed only when neither the minute nor the hour starts with *.
  const fixed = !free && c.fields[0][0] !== '*';
  if (runs.some((r) => r.at === null)) notes.push(`A clock change skips one of these times. ${fixed ? 'Debian and Ubuntu cron run such a job soon after the change. Other schedulers may skip it.' : 'A job with * for the minute is not run later to make up for it.'}`);
  if (!fixed && (all.length > runs.length || runs.some((r) => r.repeat))) notes.push('The clocks change during these runs. A job with * for the minute or hour simply follows the new time.');
  else if (runs.some((r) => r.repeat)) notes.push('A clock change makes one of these times happen twice. Debian and Ubuntu cron run a fixed-time job only once. Other schedulers may run it twice.');
  say(d.text + '.', notes.map((n) => el('p', 'note', n)));
  body.replaceChildren(...runs.map((r) => {
    if (r.at === null) return el('li', 'skip', el('span', 'when', wall(r.wall)), el('span', 'tag', 'does not exist: clocks go forward'));
    return el('li', '', el('span', 'when', wall(r.wall)), el('span', 'dim', offset(r.offset)), ...(r.repeat ? [el('span', 'tag', r.repeat === 1 ? 'happens twice: first' : 'happens twice: second')] : []), el('span', 'dim rel', inTime(r.at - now)));
  }));
  if (!runs.length) body.replaceChildren(el('li', '', 'No run in the next 30 years.'));
}

// ---- Builder ----
const val = (id: string) => $<HTMLInputElement>('#' + id).value;
function build(): void {
  const kind = val('kind'), [h, m] = val('time').split(':').map(Number);
  document.querySelectorAll<HTMLElement>('[data-for]').forEach((x) => { x.hidden = !x.dataset.for!.split(' ').includes(kind); });
  const days = [...document.querySelectorAll<HTMLInputElement>('#days input:checked')].map((x) => Number(x.value));
  const at = `${m || 0} ${h || 0}`;
  const minute = Math.max(0, Math.min(59, Math.floor(Number(val('minute'))) || 0)), dom = Math.max(1, Math.min(31, Math.floor(Number(val('dom'))) || 1));
  const week = days.length === 0 || days.length === 7 ? '*' : days.join() === '1,2,3,4,5' ? '1-5' : days.join();
  input.value = { minutes: `*/${val('every')} * * * *`, hourly: `${minute} * * * *`, daily: `${at} * * *`, weekly: `${at} * * ${week}`, monthly: `${at} ${dom} * *` }[kind]!.replace('*/1 ', '* ');
  show();
}
$('#builder').addEventListener('input', build);
input.addEventListener('input', show);
zone.onchange = show;
$('#copy').onclick = (e) => void copy(e.currentTarget as HTMLElement, input.value.trim());
document.querySelectorAll<HTMLButtonElement>('[data-expr]').forEach((b) => { b.onclick = () => { input.value = b.dataset.expr!; show(); input.focus(); }; });
document.querySelectorAll<HTMLElement>('[data-for]').forEach((x) => { x.hidden = !x.dataset.for!.split(' ').includes(val('kind')); });
show();
setInterval(() => { if (!document.hidden) show(); }, 60000);
