import { EncodeError, decodeUrl, encodeUrl, splitUrl } from '../core/encode.ts';
import { $, KEPT, copy, el, num, onRadio, radio } from './ui.ts';

const input = $<HTMLTextAreaElement>('#in'), out = $('#out'), status = $('#status'), msg = $('#msg'), table = $('#params');
let text = '', kept: string | null = null; // kept: swapped text whose line breaks a text box would change
function run(): void {
  const encode = radio('dir') === 'encode', s = kept ?? input.value;
  document.querySelectorAll<HTMLElement>('[data-dir]').forEach((x) => { x.hidden = x.dataset.dir !== radio('dir'); });
  msg.replaceChildren(...(kept !== null ? [el('p', 'note', KEPT)] : [])); text = '';
  try { text = encode ? encodeUrl(s, $<HTMLSelectElement>('#mode').value as 'part' | 'url' | 'form') : decodeUrl(s, $<HTMLInputElement>('#plus').checked); }
  catch (e) {
    if (!(e instanceof EncodeError)) throw e;
    const go = el('button', '', 'Go to this place'); go.type = 'button';
    go.onclick = () => { input.focus(); input.setSelectionRange(e.pos, e.pos + 1); };
    msg.replaceChildren(el('div', 'bad', el('h2', '', `Could not ${radio('dir')} this`), el('p', 'at', `Character ${num(e.pos + 1)}`), el('p', '', e.message), go));
  }
  out.textContent = text;
  status.textContent = text ? `${num(s.length)} characters in, ${num(text.length)} out` : '';
  $<HTMLButtonElement>('#copy').disabled = !text;
  const u = splitUrl(s);
  $('#parts').hidden = !u;
  if (u) table.replaceChildren(...u.params.slice(0, 500).map(([k, v]) => el('tr', '', el('th', '', k), el('td', '', v))), ...(u.params.length > 500 ? [el('tr', '', el('td', '', `and ${num(u.params.length - 500)} more`))] : []));
}
input.addEventListener('input', () => { kept = null; run(); });
onRadio('dir', run);
$('#mode').onchange = run; $('#plus').onchange = run;
$('#clear').onclick = () => { kept = null; input.value = ''; run(); input.focus(); };
$('#sample').onclick = () => { kept = null; input.value = radio('dir') === 'encode' ? 'Tea & cake = 100% গরম' : 'https://example.com/search?q=tea+%26+cake&city=Dh%C4%81k%C4%81&page=2'; run(); };
$('#swap').onclick = () => { if (!text) return; kept = text.includes('\r') ? text : null; input.value = text; $<HTMLInputElement>(`input[value="${radio('dir') === 'encode' ? 'decode' : 'encode'}"]`).checked = true; run(); };
$('#copy').onclick = (e) => void copy(e.currentTarget as HTMLElement, text);
run();
