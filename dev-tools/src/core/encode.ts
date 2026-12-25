// Base64 (RFC 4648) and percent-encoding (RFC 3986), strict about errors and exact about where they are.

export class EncodeError extends Error { pos: number; constructor(message: string, pos = -1) { super(message); this.pos = pos; } }

export function toBase64(b: Uint8Array, o: { url?: boolean; pad?: boolean; wrap?: number } = {}): string {
  const parts: string[] = [], step = 0x6000; // a multiple of 3, so chunks join cleanly
  for (let i = 0; i < b.length; i += step) parts.push(btoa(String.fromCharCode.apply(null, b.subarray(i, i + step) as unknown as number[])));
  let s = parts.join('');
  if (o.url) s = s.replaceAll('+', '-').replaceAll('/', '_');
  if (o.pad === false) s = s.replace(/=+$/, '');
  return o.wrap ? s.replace(new RegExp(`.{${o.wrap}}(?=.)`, 'g'), '$&\n') : s;
}

export interface Decoded { bytes: Uint8Array; notes: string[]; mime: string }
export function fromBase64(input: string): Decoded {
  const notes: string[] = [];
  const data = /^\s*data:([^,]*),/i.exec(input);
  let mime = '', start = 0;
  if (data) {
    if (!/;\s*base64\s*$/i.test(data[1])) throw new EncodeError('This data: address is not Base64. Its content is percent-encoded, so use the URL tool.', 0);
    mime = data[1].split(';')[0].trim(); start = data[0].length;
    notes.push(`Read as a data: address${mime ? ` of type ${mime}` : ''}.`);
  }
  const body = input.slice(start), bad = /[^A-Za-z0-9+/_\-=\s]/u.exec(body);
  if (bad) throw new EncodeError(`"${bad[0]}" is not a Base64 character.`, start + bad.index);
  const early = /=\s*[^=\s]/.exec(body);
  if (early) throw new EncodeError('Text continues after the = padding. This may be two Base64 values joined together.', start + early.index + early[0].length - 1);
  let s = body.replace(/\s+/g, '');
  const pad = /=*$/.exec(s)![0].length;
  s = s.slice(0, s.length - pad);
  if (/[-_]/.test(s)) {
    if (/[+/]/.test(s)) notes.push('This mixes the normal (+ /) and URL-safe (- _) alphabets. Strict decoders refuse that.');
    else notes.push('This uses the URL-safe alphabet.');
    s = s.replaceAll('-', '+').replaceAll('_', '/');
  }
  if (s.length % 4 === 1) throw new EncodeError('This Base64 is cut off: one character is left over at the end.', input.trimEnd().length - 1);
  const need = (4 - (s.length % 4)) % 4;
  if (pad && pad !== need) notes.push('The = padding has the wrong length. Strict decoders refuse that.');
  const raw = atob(s + '='.repeat(need)), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  if (need && toBase64(bytes.subarray(-(bytes.length % 3)), { pad: false }).slice(-1) !== s.slice(-1)) notes.push('The last character has unused bits set, so encoding the result again gives a slightly different ending.');
  return { bytes, notes, mime };
}

/** Text when the bytes are valid UTF-8 without control characters, otherwise null. */
export function asText(b: Uint8Array): string | null {
  try { const t = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(b); return /[\u0000-\u0008\u000e-\u001a\u001c-\u001f]/.test(t) ? null : t; } catch { return null; }
}
const MAGIC: [string, string, string][] = [
  ['89504e470d0a1a0a', 'PNG image', 'png'], ['ffd8ff', 'JPEG image', 'jpg'], ['47494638', 'GIF image', 'gif'], ['25504446', 'PDF document', 'pdf'], ['504b0304', 'ZIP archive (also Office files and APKs)', 'zip'],
  ['1f8b', 'gzip data', 'gz'], ['7f454c46', 'Linux program', 'bin'], ['0061736d', 'WebAssembly module', 'wasm'], ['774f4632', 'WOFF2 font', 'woff2'], ['53514c69746520666f726d6174203300', 'SQLite database', 'sqlite'],
];
export function sniff(b: Uint8Array): { name: string; ext: string } | null {
  const hex = [...b.subarray(0, 16)].map((x) => x.toString(16).padStart(2, '0')).join('');
  if (hex.startsWith('52494646') && hex.slice(16, 24) === '57454250') return { name: 'WebP image', ext: 'webp' };
  const m = MAGIC.find(([k]) => hex.startsWith(k));
  return m ? { name: m[1], ext: m[2] } : null;
}
export function hexDump(b: Uint8Array, max = 512): string {
  const out: string[] = [];
  for (let i = 0; i < Math.min(b.length, max); i += 16) {
    const row = [...b.subarray(i, Math.min(i + 16, max))];
    out.push(`${i.toString(16).padStart(6, '0')}  ${row.map((x) => x.toString(16).padStart(2, '0')).join(' ').padEnd(47)}  ${row.map((x) => (x > 31 && x < 127 ? String.fromCharCode(x) : '.')).join('')}`);
  }
  return out.join('\n');
}

/** part: everything except letters, digits and - . _ ~ is encoded. url: characters with a meaning in an address stay. form: like part, with + for spaces. */
export function encodeUrl(s: string, mode: 'part' | 'url' | 'form'): string {
  if (!s.isWellFormed()) throw new EncodeError('The text has half of a character pair (a lone surrogate), which cannot be encoded.', s.search(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/));
  // An address that already has %41-style codes keeps them, so nothing is encoded twice.
  if (mode === 'url') return s.split(/(%[0-9a-f]{2})/i).map((x, i) => (i % 2 ? x : encodeURI(x).replaceAll('%5B', '[').replaceAll('%5D', ']'))).join('');
  const t = encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  return mode === 'form' ? t.replaceAll('%20', '+') : t;
}
export function decodeUrl(s: string, plus: boolean): string {
  const bad = /%(?![0-9a-f]{2})/i.exec(s);
  if (bad) throw new EncodeError('A % must be followed by two hexadecimal digits. A plain percent sign is written %25.', bad.index);
  let at = 0;
  return s.split(/((?:%[0-9a-f]{2})+)/i).map((x, i) => {
    const from = at;
    at += x.length;
    if (i % 2 === 0) return plus ? x.replaceAll('+', ' ') : x;
    try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Uint8Array.from(x.match(/%../g)!, (h) => parseInt(h.slice(1), 16))); }
    catch { throw new EncodeError(`${x.slice(0, 24)} is not valid UTF-8. It may use an older encoding such as Latin-1.`, from); }
  }).join('');
}
export interface UrlParts { base: string; params: [string, string][]; hash: string }
/** Splits an address or a bare query string by hand, so nothing is normalised. */
export function splitUrl(s: string): UrlParts | null {
  s = s.trim();
  if (/\s/.test(s)) return null;
  const h = s.indexOf('#'), hash = h >= 0 ? s.slice(h + 1) : '', left = h >= 0 ? s.slice(0, h) : s, q = left.indexOf('?');
  const query = q >= 0 ? left.slice(q + 1) : /^[^/:?#=]+=/.test(left) ? left : '';
  if (!query) return null;
  const one = (x: string) => { try { return decodeUrl(x, true); } catch { return x; } };
  return { base: q >= 0 ? left.slice(0, q) : '', hash, params: query.split('&').filter(Boolean).map((p) => { const i = p.indexOf('='); return i < 0 ? [one(p), ''] : [one(p.slice(0, i)), one(p.slice(i + 1))]; }) };
}
