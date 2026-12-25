import { TimeError, UNITS, type Unit, inUnit, iso, readTime, toMs } from '../core/epoch.ts';
import { $, copy, el, fillZones, flash } from './ui.ts';

const input = $<HTMLInputElement>('#expr'), zone = $<HTMLSelectElement>('#zone'), unit = $<HTMLSelectElement>('#unit'), msg = $('#msg'), rows = $('#rows'), clock = $('#clock');
const local = fillZones(zone), rel = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [['second', 60], ['minute', 60], ['hour', 24], ['day', 365], ['year', Infinity]];
function ago(ms: number): string { let v = ms / 1000; for (const [u, n] of STEPS) { if (Math.abs(v) < n) return rel.format(Math.round(v), u); v /= n; } return ''; }

let shown: number | null = null;
function run(): void {
  const tz = zone.value;
  try {
    const m = readTime(input.value, tz, unit.value as Unit | 'auto'), ms = toMs(m.ns);
    input.removeAttribute('aria-invalid');
    const list: [string, string][] = [['UTC', iso(m.ns, 'UTC')], [tz.replaceAll('_', ' '), iso(m.ns, tz)], ...(tz !== local && local !== 'UTC' ? [[`${local.replaceAll('_', ' ')} (yours)`, iso(m.ns, local)] as [string, string]] : []),
      ['In words', new Intl.DateTimeFormat('en-GB', { timeZone: tz, dateStyle: 'full', timeStyle: 'long' }).format(ms)], ...(Object.keys(UNITS) as Unit[]).map((u): [string, string] => [UNITS[u].name[0].toUpperCase() + UNITS[u].name.slice(1), inUnit(m.ns, u)])];
    shown = ms; $('#text').textContent = ago(ms - Date.now());
    msg.replaceChildren(...[...(m.unit ? [`Read as ${UNITS[m.unit].name} since 1 January 1970 UTC.`] : []), ...m.notes].map((n) => el('p', 'note', n)));
    rows.replaceChildren(...list.filter(([k], i) => !(k === 'UTC' && i > 0)).map(([k, v]) => { const b = el('button', '', 'Copy'); b.type = 'button'; b.setAttribute('aria-label', `Copy ${k}`); b.onclick = () => void copy(b, v); return el('tr', '', el('th', '', k), el('td', '', v), el('td', 'act', b)); }));
  } catch (e) {
    if (!(e instanceof TimeError)) throw e;
    shown = null; $('#text').textContent = ''; rows.replaceChildren(); input.setAttribute('aria-invalid', 'true');
    msg.replaceChildren(input.value.trim() ? el('div', 'bad', el('p', '', e.message)) : el('p', 'dim', e.message));
  }
}
const tick = () => { clock.textContent = String(Math.floor(Date.now() / 1000)); };
setInterval(tick, 1000); tick();
setInterval(() => { const t = shown === null ? '' : ago(shown - Date.now()); if (t !== $('#text').textContent) $('#text').textContent = t; }, 30000);
$('#now').onclick = (e) => { input.value = String(Date.now()); unit.value = 'auto'; run(); flash(e.currentTarget as HTMLElement, 'Updated'); };
$('#copynow').onclick = (e) => void copy(e.currentTarget as HTMLElement, clock.textContent!);
input.addEventListener('input', run); zone.onchange = run; unit.onchange = run;
if (!input.value) input.value = String(Math.floor(Date.now() / 1000));
run();
