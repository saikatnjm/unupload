import { CLAIMS, type Jwt, JwtError, decodeJwt, timing, verify } from '../core/jwt.ts';
import { $, copy, el } from './ui.ts';

const when = $('#when'), input = $<HTMLTextAreaElement>('#in'), key = $<HTMLTextAreaElement>('#key'), msg = $('#msg'), result = $('#result'), b64 = $<HTMLInputElement>('#b64');
let jwt: Jwt | null = null, turn = 0;
const rel = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const ago = (ms: number) => { if (Math.abs(ms) > 8.64e15) return 'at a time too far away to show'; const m = ms / 60000, a = Math.abs(m); return a < 1 ? 'about now' : a < 60 ? rel.format(Math.round(m), 'minute') : a < 2880 ? rel.format(Math.round(m / 60), 'hour') : rel.format(Math.round(m / 1440), 'day'); };

let shown = '';
/** Runs again every half minute, so "expires in" stays true. Writes only when something changed. */
function times(): void {
  if (!jwt) return;
  const now = Date.now(), t = timing(jwt, now), dl = el('dl');
  const exp = jwt.payload.claims.get('exp')?.number;
  const line = t.state === 'expired' ? `Expired ${ago(exp! * 1000 - now)}` : t.state === 'early' ? 'Not valid yet' : t.state === 'none' ? 'No expiry time' : `Expires ${ago(exp! * 1000 - now)}`;
  when.className = t.state === 'expired' || t.state === 'early' ? 'warnline' : '';
  if (when.textContent !== line) when.textContent = line;
  for (const [k, label] of Object.entries(CLAIMS)) {
    const c = jwt.payload.claims.get(k);
    if (!c) continue;
    let v = c.string ?? c.text;
    if (c.number !== null && ['exp', 'nbf', 'iat'].includes(k)) { const d = new Date(c.number * 1000); if (!Number.isNaN(d.getTime())) v = `${d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'long' })} (${ago(d.getTime() - now)})`; }
    dl.append(el('dt', '', `${label} (${k})`), el('dd', '', v));
  }
  const text = when.textContent + dl.textContent;
  if (text === shown && $('#claims').childElementCount) return;
  shown = text;
  $('#claims').replaceChildren(dl, ...[...jwt.notes, ...t.notes].map((n) => el('p', 'note', n)));
}
function run(): void {
  shown = '';
  jwt = null; msg.replaceChildren(); $('#decoded').hidden = true;
  if (input.value.trim()) {
    try { jwt = decodeJwt(input.value); } catch (e) { if (!(e instanceof JwtError)) throw e; msg.replaceChildren(el('div', 'bad', el('h2', '', 'Could not read this token'), el('p', '', e.message))); }
  }
  if (jwt) {
    $('#decoded').hidden = false;
    $('#head').textContent = jwt.header.json; $('#body').textContent = jwt.payload.json;
    times();
    const hmac = /^HS/.test(jwt.alg);
    $('#keylabel').textContent = hmac ? `Secret for ${jwt.alg}` : `Public key for ${jwt.alg || 'this token'} (PEM or JWK)`;
    $('#b64row').hidden = !hmac;
  }
  void check();
}
async function check(): Promise<void> {
  const me = ++turn, say = (t: string, cls = '') => { if (me === turn) { result.className = cls; result.textContent = t; } };
  if (!jwt || !key.value.trim()) return say('Not checked yet. Anyone can write a token, so do not trust its content until the signature is checked.', 'dim');
  try {
    if (await verify(jwt, key.value, b64.checked)) say('The signature matches this key.', 'good');
    else {
      // A space or line break at the end is easy to paste and hard to see, but it is a real part of a secret.
      const edge = /^HS/.test(jwt.alg) && !b64.checked && key.value !== key.value.trim();
      if (edge && await verify(jwt, key.value.trim(), false)) say('The signature matches this secret without the spaces or line breaks around it.', 'good');
      else say(`The signature does not match. The key is wrong or the token was changed.${edge ? ' The secret has a space or line break at one end. It does not match without that either.' : ''}`, 'bad');
    }
  }
  catch (e) { say(e instanceof JwtError ? e.message : 'The browser could not check this signature.', 'bad'); }
}
input.addEventListener('input', run); key.addEventListener('input', () => void check()); b64.onchange = () => void check();
$('#clear').onclick = () => { input.value = ''; key.value = ''; run(); input.focus(); };
$('#sample').onclick = () => {
  input.value = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
  key.value = 'your-256-bit-secret'; b64.checked = false; run();
};
$('#copyhead').onclick = (e) => void copy(e.currentTarget as HTMLElement, jwt?.header.json ?? '');
$('#copybody').onclick = (e) => void copy(e.currentTarget as HTMLElement, jwt?.payload.json ?? '');
run();
setInterval(times, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) times(); });
