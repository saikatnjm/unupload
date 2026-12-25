import { EncodeError, asText, fromBase64, hexDump, sniff, toBase64 } from '../core/encode.ts';
import { $, KEPT, copy, el, flash, num, onRadio, radio, save, size } from './ui.ts';

const SHOWN = 200_000, MAX = 50e6;
const input = $<HTMLTextAreaElement>('#in'), out = $('#out'), status = $('#status'), msg = $('#msg'), held = $('#held'), file = $<HTMLInputElement>('#file');
let bytes: Uint8Array | null = null, name = '', text = '', result: Uint8Array<ArrayBuffer> | null = null, ext = 'txt', kept: string | null = null; // kept: swapped text whose line breaks a text box would change
const on = (id: string) => $<HTMLInputElement>('#' + id).checked;

function done(t: string, note: string, ...extra: Node[]): void {
  text = t; out.replaceChildren(t.slice(0, SHOWN), ...(t.length > SHOWN ? [el('span', 'n', `\n\nThe first ${num(SHOWN)} characters are shown. Copy or Download gives you everything.`)] : []));
  status.textContent = note; msg.replaceChildren(...extra);
  document.querySelectorAll<HTMLButtonElement>('[data-need]').forEach((b) => { b.disabled = !note; });
}
function run(): void {
  const encode = radio('dir') === 'encode';
  document.querySelectorAll<HTMLElement>('[data-dir]').forEach((x) => { x.hidden = x.dataset.dir !== radio('dir'); });
  $('#inlabel').textContent = encode ? 'Your text or file' : 'Your Base64';
  input.placeholder = encode ? 'Paste text here, or open a file' : 'Paste Base64 here';
  result = null;
  if (encode) {
    ext = 'txt';
    const src = bytes ?? new TextEncoder().encode(kept ?? input.value);
    if (!src.length) return done('', '');
    const lone = kept !== null ? [el('p', 'note', KEPT)] : !bytes && !input.value.isWellFormed() ? [el('p', 'note', 'The text has half of a character pair (a lone surrogate). It was replaced, because UTF-8 cannot hold it.')] : [];
    const t = toBase64(src, { url: on('url'), pad: on('pad'), wrap: on('wrap') ? 76 : 0 });
    return done(t, `${size(src.length)} in, ${num(t.length)} characters out`, ...lone);
  }
  const file = bytes ? asText(bytes) : null;
  if (bytes && file === null) { done('', ''); msg.replaceChildren(el('div', 'bad', el('h2', '', 'This file is not Base64'), el('p', '', 'It holds binary data or text that is not UTF-8. To turn a file into Base64, choose Encode.'))); return; }
  const src = file ?? kept ?? input.value;
  if (!src.trim()) return done('', '');
  try {
    const d = fromBase64(src), t = asText(d.bytes), kind = sniff(d.bytes);
    result = new Uint8Array(d.bytes);
    const notes = d.notes.map((n) => el('p', 'note', n));
    if (t !== null) { ext = 'txt'; done(t, `${size(d.bytes.length)} of UTF-8 text`, ...notes); }
    else { ext = kind?.ext ?? 'bin'; done(hexDump(d.bytes), `${size(d.bytes.length)} of binary data${kind ? `, looks like a ${kind.name}` : ''}`, el('p', 'note', 'This is not text, so the first 512 bytes are shown as hexadecimal. Download gives you the real file.'), ...notes); $<HTMLButtonElement>('#copy').disabled = true; }
  } catch (e) {
    if (!(e instanceof EncodeError)) throw e;
    done('', '');
    const go = el('button', '', 'Go to this place'); go.type = 'button';
    go.onclick = () => { input.focus(); input.setSelectionRange(e.pos, e.pos + 1); };
    msg.replaceChildren(el('div', 'bad', el('h2', '', 'This is not valid Base64'), ...(e.pos >= 0 ? [el('p', 'at', `Character ${num(e.pos + 1)}`)] : []), el('p', '', e.message), ...(e.pos >= 0 && !bytes ? [go] : [])));
  }
}
async function open(f: File): Promise<void> {
  if (f.size > MAX) { status.textContent = `This file is ${size(f.size)}. The limit is ${size(MAX)}.`; return; }
  let data: ArrayBuffer;
  try { data = await f.arrayBuffer(); } catch { status.textContent = `${f.name} could not be read. Is it a folder?`; return; }
  bytes = new Uint8Array(data); kept = null; name = f.name;
  input.hidden = true; held.hidden = false; held.firstElementChild!.textContent = `${f.name}, ${size(f.size)}`;
  run();
}
function clear(): void { bytes = null; kept = null; name = ''; input.value = ''; input.hidden = false; held.hidden = true; run(); }
let timer = 0;
input.addEventListener('input', () => { kept = null; clearTimeout(timer); timer = window.setTimeout(() => { timer = 0; run(); }, input.value.length > 200000 ? 300 : 60); });
const settle = () => { if (timer) { clearTimeout(timer); timer = 0; run(); } }; // Copy must never give the result of older text
onRadio('dir', run);
for (const id of ['url', 'pad', 'wrap']) $('#' + id).onchange = run;
$('#open').onclick = () => file.click();
file.onchange = () => { if (file.files?.[0]) void open(file.files[0]); file.value = ''; };
document.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
document.addEventListener('drop', (e) => { if (e.dataTransfer?.files[0]) { e.preventDefault(); void open(e.dataTransfer.files[0]); } });
$('#clear').onclick = () => { clear(); input.focus(); };
$('#sample').onclick = () => { clear(); input.value = radio('dir') === 'encode' ? 'Hello, Zoë 👋' : 'SGVsbG8sIFpvw6sg8J+Riw=='; run(); };
$('#swap').onclick = (e) => {
  if (!text || (radio('dir') === 'decode' && result && asText(result) === null)) { flash(e.currentTarget as HTMLElement, 'Nothing to swap'); return; }
  const t = text; clear(); input.value = t; if (t.includes('\r')) kept = t; $<HTMLInputElement>(`input[value="${radio('dir') === 'encode' ? 'decode' : 'encode'}"]`).checked = true; run();
};
$('#copy').onclick = (e) => { settle(); void copy(e.currentTarget as HTMLElement, text); };
$('#download').onclick = () => { settle(); if (text || result) save(new Blob([result ?? text]), radio('dir') === 'encode' ? `${name || 'encoded'}.b64.txt` : `decoded.${ext}`); };
run();
