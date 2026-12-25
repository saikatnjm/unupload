import { type Style, inspectUuid, render, v4, v7 } from '../core/uuid.ts';
import { $, copy, el, num, onRadio, radio, save } from './ui.ts';

const SHOWN = 1000;
const count = $<HTMLInputElement>('#count'), out = $('#out'), status = $('#status'), box = $<HTMLInputElement>('#id'), info = $('#info');
let ids: string[] = [];
const style = (): Style => ({ upper: $<HTMLInputElement>('#upper').checked, hyphens: $<HTMLInputElement>('#hyphens').checked, comma: $<HTMLInputElement>('#comma').checked, wrap: $<HTMLSelectElement>('#wrap').value as Style['wrap'] });
function show(): void {
  out.textContent = render(ids.slice(0, SHOWN), style());
  status.textContent = `${num(ids.length)} ${ids.length === 1 ? 'UUID' : 'UUIDs'}, version ${radio('ver')}.${ids.length > SHOWN ? ` The first ${num(SHOWN)} are shown. Copy and Download give all of them.` : ''}`;
}
function make(): void {
  const n = Math.max(1, Math.min(100000, Math.floor(Number(count.value)) || 1));
  count.value = String(n);
  ids = radio('ver') === '7' ? v7(n) : v4(n);
  show();
}
$('#make').onclick = make;
count.addEventListener('keydown', (e) => { if (e.key === 'Enter') make(); });
onRadio('ver', make);
for (const id of ['upper', 'hyphens', 'comma', 'wrap']) $('#' + id).onchange = show;
$('#copy').onclick = (e) => void copy(e.currentTarget as HTMLElement, render(ids, style()));
$('#download').onclick = () => save(new Blob([render(ids, style()) + '\n'], { type: 'text/plain' }), 'uuids.txt');

function inspect(): void {
  const r = inspectUuid(box.value);
  if (!r.ok) { info.replaceChildren(el('p', box.value.trim() ? 'bad' : 'dim', r.why)); return; }
  const dl = el('dl');
  const add = (k: string, v: string) => dl.append(el('dt', '', k), el('dd', '', v));
  add('UUID', r.id);
  if (r.time !== null) {
    const d = new Date(r.time);
    add('Created (UTC)', Number.isNaN(d.getTime()) ? 'Out of range' : d.toISOString().replace('T', ' ').replace('Z', ''));
    if (!Number.isNaN(d.getTime())) add('Created (your time)', d.toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'long' }));
  }
  for (const [k, v] of r.facts) add(k, v);
  info.replaceChildren(el('h3', '', r.title), el('p', '', r.about), dl);
}
box.addEventListener('input', inspect);
$('#usefirst').onclick = () => { box.value = ids[0]; inspect(); };
make(); inspect();
