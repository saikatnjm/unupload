// A lossless JSON reader. It never builds JavaScript values: it records where each token sits in the
// original text, so numbers, escapes, duplicate keys and key order come out exactly as they went in.
// It is iterative (no recursion), so nesting depth is limited only by memory.

export const OBJ = 1, ARR = 2, STR = 3, NUM = 4, TRUE = 5, FALSE = 6, NULL = 7;
export const KIND = 7, KEY_ESC = 16, VAL_ESC = 32; // `kind` = low 3 bits + flags for "contains a backslash"

export interface Doc {
  text: string;
  n: number;
  kind: Uint8Array;
  start: Uint32Array;    // value start
  end: Uint32Array;      // value end (exclusive)
  parent: Int32Array;    // -1 for the root
  next: Uint32Array;     // first node after this node's subtree
  keyStart: Uint32Array; // object member: key start (at the quote). Array item: its index.
  keyEnd: Uint32Array;   // object member: key end. 0 when the node has no key.
  count: Uint32Array;    // children of a container
  lines: Uint32Array;    // non-empty containers with a smaller id (gives line numbers in constant time)
  maxDepth: number;
  bom: boolean;
}

export type ErrorCode =
  | 'empty' | 'trailing-comma' | 'missing-comma' | 'missing-colon' | 'extra-comma' | 'unclosed' | 'mismatch' | 'stray-close'
  | 'unclosed-string' | 'newline-in-string' | 'control-char' | 'bad-escape' | 'bad-unicode' | 'single-quote' | 'smart-quote'
  | 'comment' | 'literal' | 'unquoted' | 'number' | 'space' | 'after-end' | 'unexpected' | 'key' | 'missing-value';

export class JsonError extends Error {
  code: ErrorCode; pos: number; ref: number; info: string;
  constructor(code: ErrorCode, pos: number, ref = -1, info = '') {
    super(code);
    this.code = code; this.pos = pos; this.ref = ref; this.info = info;
  }
}

const isDigit = (c: number) => c >= 48 && c <= 57;
/** Spaces that are not JSON spaces, and characters that cannot be seen. They come in from web pages and chat programs. */
const isInvisible = (c: number) => c === 0xa0 || c === 0xad || c === 0x85 || c === 11 || c === 12 || c === 0x3000 || c === 0xfeff || (c >= 0x2000 && c <= 0x200f) || (c >= 0x2028 && c <= 0x202f) || (c >= 0x2060 && c <= 0x206f);
const isWord = (c: number) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || isDigit(c) || c === 95 || c === 36 || (c > 0xbf && !isInvisible(c));
const hexVal = (c: number) => isDigit(c) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102);

/** With `lines`, the text is one JSON value per line, read as the items of one list. The values themselves follow the same strict rules. */
export function parse(text: string, lines = false): Doc {
  const len = text.length;
  let cap = Math.max(64, Math.min(len + 1, (len >> 4) + 64));
  let kind = new Uint8Array(cap), start = new Uint32Array(cap), end = new Uint32Array(cap), parent = new Int32Array(cap);
  let next = new Uint32Array(cap), keyStart = new Uint32Array(cap), keyEnd = new Uint32Array(cap), count = new Uint32Array(cap);
  const grow = () => {
    cap = Math.min(len + 1, cap * 2);
    const g = <T extends Uint8Array | Uint32Array | Int32Array>(a: T): T => {
      const b = new (a.constructor as new (n: number) => T)(cap);
      b.set(a);
      return b;
    };
    kind = g(kind); start = g(start); end = g(end); parent = g(parent);
    next = g(next); keyStart = g(keyStart); keyEnd = g(keyEnd); count = g(count);
  };

  let i = 0, n = 0, cur = -1, depth = 0, maxDepth = 0, esc = false;
  const bom = text.charCodeAt(0) === 0xfeff;
  if (bom) i = 1;

  // Reads a string whose opening quote is at i; leaves i after the closing quote.
  const string = () => {
    const from = i;
    esc = false;
    for (i++; ; i++) {
      const c = text.charCodeAt(i);
      if (c === 34) { i++; return; }
      if (c === 92) {
        esc = true;
        const e = text.charCodeAt(++i);
        if (e === 117) {
          for (let k = 1; k <= 4; k++) if (!hexVal(text.charCodeAt(i + k))) throw new JsonError('bad-unicode', i - 1, from);
          i += 4;
        } else if (!(e === 34 || e === 92 || e === 47 || e === 98 || e === 102 || e === 110 || e === 114 || e === 116)) {
          if (i >= len) throw new JsonError('unclosed-string', from, from);
          throw new JsonError('bad-escape', i - 1, from, text[i]);
        }
      } else if (c < 32) {
        throw new JsonError(c === 10 || c === 13 ? 'newline-in-string' : 'control-char', i, from, c.toString(16).padStart(4, '0').toUpperCase());
      } else if (c !== c) throw new JsonError('unclosed-string', from, from); // NaN: past the end
    }
  };

  const number = () => {
    const from = i;
    const bad = (why: string): never => { throw new JsonError('number', from, -1, why); };
    if (text.charCodeAt(i) === 45) i++;
    let c = text.charCodeAt(i);
    if (c === 48) {
      c = text.charCodeAt(++i);
      if (isDigit(c)) bad('zero');
      if (c === 120 || c === 88) bad('hex');
    } else if (isDigit(c)) {
      do c = text.charCodeAt(++i); while (isDigit(c));
    } else if (text.startsWith('Infinity', i)) throw new JsonError('literal', from, -1, '-Infinity');
    else bad(c === 46 ? 'dot-start' : 'minus');
    if (c === 46) {
      c = text.charCodeAt(++i);
      if (!isDigit(c)) bad('dot-end');
      do c = text.charCodeAt(++i); while (isDigit(c));
    }
    if (c === 101 || c === 69) {
      c = text.charCodeAt(++i);
      if (c === 43 || c === 45) c = text.charCodeAt(++i);
      if (!isDigit(c)) bad('exponent');
      do c = text.charCodeAt(++i); while (isDigit(c));
    }
    if (c === 95) bad('underscore');
    if (c === 110) bad('bigint');
    if (isWord(c) || c === 46) bad('tail');
  };

  // Explains a character that cannot start what we expected here.
  const wrong = (at: number, want: 'value' | 'key' | 'after'): never => {
    const c = text.charCodeAt(at), ch = String.fromCodePoint(text.codePointAt(at)!);
    if (c === 47 && (text[at + 1] === '/' || text[at + 1] === '*')) throw new JsonError('comment', at);
    if (c === 35) throw new JsonError('comment', at);
    if (c === 39 || c === 96) throw new JsonError('single-quote', at, -1, ch);
    if (c === 0x201c || c === 0x201d || c === 0x2018 || c === 0x2019 || c === 0xab || c === 0xbb) throw new JsonError('smart-quote', at, -1, ch);
    if (isInvisible(c))
      throw new JsonError('space', at, -1, c.toString(16).padStart(4, '0').toUpperCase());
    if (want !== 'after' && isWord(c) && (want === 'key' || !isDigit(c))) {
      let e = at;
      while (e < len && e - at < 60 && isWord(text.charCodeAt(e))) e++;
      throw new JsonError(want === 'key' ? 'unquoted' : 'literal', at, -1, text.slice(at, e));
    }
    if (want === 'value' && (c === 43 || c === 46)) throw new JsonError('number', at, -1, c === 43 ? 'plus' : 'dot-start');
    if (c === 125 || c === 93) {
      if (cur < 0 || (lines && cur === 0)) throw new JsonError('stray-close', at, -1, ch);
      const isObj = kind[cur] === OBJ;
      if ((c === 125) !== isObj) throw new JsonError('mismatch', at, start[cur], ch);
      if (want === 'value') throw new JsonError('missing-value', at);
    }
    if (c === 44) throw new JsonError('extra-comma', at);
    throw new JsonError(want === 'key' ? 'key' : 'unexpected', at, -1, ch);
  };

  // What we need next. Values: 0 value, 1 value or ], 2 key, 3 key or }, 4 comma or close.
  let need = 0, comma = -1, done = 0, kS = 0, kE = 0, kF = 0;
  if (lines) { kind[0] = ARR; parent[0] = -1; start[0] = 0; n = 1; cur = 0; depth = maxDepth = 1; }
  for (;;) {
    let c = text.charCodeAt(i);
    while (c === 32 || c === 10 || c === 13 || c === 9) c = text.charCodeAt(++i);
    if (lines && cur === 0) { // between lines
      if (i >= len) { if (n === 1) throw new JsonError('empty', len); end[0] = len; next[0] = n; break; }
      if (need === 4) {
        if (!/[\r\n]/.test(text.slice(done, i))) throw new JsonError('after-end', i, done, text[i]);
        need = 0;
      }
      if (c === 93) throw new JsonError('stray-close', i, -1, ']');
    }
    if (i >= len) {
      if (n === 0) throw new JsonError('empty', len);
      if (cur < 0) break;
      throw new JsonError('unclosed', len, start[cur], text[start[cur]]);
    }

    if (need === 4) {
      if (cur < 0) throw new JsonError('after-end', i, end[0], text[i]);
      const obj = kind[cur] === OBJ;
      if (c === 44) { comma = i++; need = obj ? 2 : 0; continue; }
      if (c === (obj ? 125 : 93)) {
        end[cur] = ++i; next[cur] = n; cur = parent[cur]; depth--; done = i;
        continue;
      }
      if (c === 34 || c === 123 || c === 91 || isDigit(c) || c === 45 || (isWord(c) && !obj)) throw new JsonError('missing-comma', i, done || i, text[i]);
      if (obj && c === 58) throw new JsonError('unexpected', i, -1, ':');
      if (obj && isWord(c)) throw new JsonError('missing-comma', i, done || i, text[i]);
      wrong(i, 'after');
    }

    if (need >= 2) {
      if (c === 125) {
        if (need === 2) throw new JsonError('trailing-comma', comma, -1, '}');
        end[cur] = ++i; next[cur] = n; cur = parent[cur]; depth--; need = 4; done = i;
        continue;
      }
      if (c !== 34) wrong(i, 'key');
      kS = i; string(); kE = i; kF = esc ? KEY_ESC : 0;
      c = text.charCodeAt(i);
      while (c === 32 || c === 10 || c === 13 || c === 9) c = text.charCodeAt(++i);
      if (i >= len) throw new JsonError('unclosed', len, start[cur], '{');
      if (c !== 58) {
        if (c === 47 || c === 35 || isInvisible(c)) wrong(i, 'after');
        throw new JsonError('missing-colon', i, kS, text[i]);
      }
      i++; need = 0; comma = -1;
      continue;
    }

    if (c === 93 && cur >= 0 && kind[cur] === ARR) {
      if (need === 0) throw new JsonError('trailing-comma', comma, -1, ']');
      end[cur] = ++i; next[cur] = n; cur = parent[cur]; depth--; need = 4; done = i;
      continue;
    }

    // A value starts here.
    if (n === cap) grow();
    const id = n++;
    parent[id] = cur; start[id] = i;
    if (cur >= 0) {
      if (kind[cur] === OBJ) { keyStart[id] = kS; keyEnd[id] = kE; }
      else { keyStart[id] = count[cur]; kF = 0; }
      count[cur]++;
    }
    if (c === 34) { string(); kind[id] = STR | kF | (esc ? VAL_ESC : 0); }
    else if (c === 123 || c === 91) {
      // Containers keep flags off so `kind[cur] === OBJ` stays a plain compare; keys are re-checked by keyHasEscape().
      kind[id] = c === 123 ? OBJ : ARR;
      cur = id; i++; need = c === 123 ? 3 : 1;
      if (++depth > maxDepth) maxDepth = depth;
      continue;
    } else if (isDigit(c) || c === 45) { number(); kind[id] = NUM | kF; }
    else {
      const w = c === 116 ? 'true' : c === 102 ? 'false' : c === 110 ? 'null' : '';
      if (w && text.startsWith(w, i) && !isWord(text.charCodeAt(i + w.length))) {
        i += w.length;
        kind[id] = (c === 116 ? TRUE : c === 102 ? FALSE : NULL) | kF;
      } else { n--; wrong(i, 'value'); }
    }
    end[id] = i; next[id] = n; need = 4; done = i;
  }

  const before = new Uint32Array(n + 1);
  for (let k = 0, s = 0; k < n; k++) { before[k] = s; if (count[k] > 0) s++; before[k + 1] = s; }
  return { text, n, kind, start, end, parent, next, keyStart, keyEnd, count, lines: before, maxDepth, bom };
}

export const kindOf = (d: Doc, id: number) => d.kind[id] & KIND;
export const isContainer = (d: Doc, id: number) => (d.kind[id] & KIND) <= ARR;
export const rawKey = (d: Doc, id: number) => d.text.slice(d.keyStart[id], d.keyEnd[id]);
/** The decoded key of an object member. */
export function keyOf(d: Doc, id: number): string {
  const raw = rawKey(d, id);
  return raw.includes('\\') ? (JSON.parse(raw) as string) : raw.slice(1, -1);
}
export function depthOf(d: Doc, id: number): number {
  let k = 0;
  while ((id = d.parent[id]) >= 0) k++;
  return k;
}

// ---- Error text -------------------------------------------------------------------------------------------

export interface Where { line: number; col: number }
/** 1-based line and column. Columns count characters, so an emoji is one column. */
export function where(text: string, pos: number): Where {
  let line = 1, from = 0;
  for (let i = 0; i < pos; i++) {
    const c = text.charCodeAt(i);
    if (c === 10 || (c === 13 && text.charCodeAt(i + 1) !== 10)) { line++; from = i + 1; }
  }
  let col = 1;
  for (let i = from; i < pos; i++) { const c = text.charCodeAt(i); if (!(c >= 0xdc00 && c <= 0xdfff)) col++; }
  return { line, col };
}

export interface Explained { pos: number; line: number; col: number; title: string; help: string; before: string; at: string; after: string }

const NUMBERS: Record<string, string> = {
  zero: 'JSON numbers cannot start with a zero. Remove the leading zero, or put quotes around the value if it is a code such as a postcode.',
  hex: 'JSON has no hexadecimal numbers. Write the decimal value, or put quotes around it.',
  plus: 'JSON numbers cannot start with a plus sign. Remove it.',
  minus: 'A minus sign must be followed by a digit.',
  'dot-start': 'JSON numbers need a digit before the decimal point. Write 0.5, not .5.',
  'dot-end': 'JSON numbers need a digit after the decimal point. Write 5 or 5.0, not 5.',
  exponent: 'The exponent (the part after e) needs at least one digit.',
  underscore: 'JSON numbers cannot contain underscores. Remove them.',
  bigint: 'The n suffix is JavaScript, not JSON. Remove it: JSON numbers can already have any number of digits.',
  tail: 'There is extra text directly after this number. Put quotes around the whole value if it is text.',
};

export function explain(text: string, e: JsonError): Explained {
  const at = where(text, e.pos);
  const ref = e.ref >= 0 ? where(text, e.ref) : at;
  const spot = `line ${ref.line}, column ${ref.col}`;
  let title = '', help = '';
  switch (e.code) {
    case 'empty': title = 'There is no JSON here yet'; help = 'The input is empty or only has spaces.'; break;
    case 'trailing-comma': title = `Extra comma before the closing ${e.info}`; help = 'JSON does not allow a comma after the last item. Remove this comma.'; break;
    case 'extra-comma': title = 'Comma with nothing before it'; help = 'A value or key is missing here, or the comma is doubled.'; break;
    case 'missing-comma': title = 'Missing comma'; help = `Items must be separated by commas. Add one after the previous value, which ends at ${spot}.`; break;
    case 'missing-colon': title = 'Missing colon after a key'; help = `The key that starts at ${spot} must be followed by a colon and then its value.`; break;
    case 'missing-value': title = 'Missing value'; help = 'A key and colon are here, but no value follows. Add one, or use null.'; break;
    case 'unclosed': title = `The JSON ends too early`; help = `The ${e.info} opened at ${spot} is never closed. Part of the text may be cut off.`; break;
    case 'mismatch': title = `Wrong closing bracket ${e.info}`; help = `The bracket opened at ${spot} is ${text[e.ref]}, so it needs ${text[e.ref] === '{' ? '}' : ']'} to close it.`; break;
    case 'stray-close': title = `Closing ${e.info} without an opening one`; help = 'Remove it, or check that the start of the text was copied.'; break;
    case 'unclosed-string': title = 'Text is missing its closing quote'; help = 'This string starts here and runs to the end of the input. Add the closing ".'; break;
    case 'newline-in-string': title = 'Line break inside a string'; help = `The string that starts at ${spot} has no closing " on its own line. Add the quote, or write the line break as \\n.`; break;
    case 'control-char': title = e.info === '0009' ? 'Tab character inside a string' : `Control character U+${e.info} inside a string`; help = `Invisible control characters must be escaped. Write this one as ${e.info === '0009' ? '\\t' : '\\u' + e.info}.`; break;
    case 'bad-escape': title = `\\${e.info} is not a valid escape`; help = 'After a backslash JSON allows only " \\ / b f n r t or u and four hex digits. For a real backslash, as in a Windows path, write \\\\.'; break;
    case 'bad-unicode': title = 'Incomplete \\u escape'; help = '\\u must be followed by exactly four hex digits, for example \\u00e9.'; break;
    case 'single-quote': title = `${e.info === '`' ? 'Backtick' : 'Single quote'} instead of a double quote`; help = 'JSON keys and text must use straight double quotes: "like this".'; break;
    case 'smart-quote': title = `Curly quote ${e.info}`; help = 'A word processor or chat app probably changed the quotes. Replace them with straight double quotes: ".'; break;
    case 'comment': title = 'Comments are not allowed in JSON'; help = 'Some config files accept comments (often called JSONC or JSON5), but standard JSON does not. Remove the comment.'; break;
    case 'unquoted': title = `The key ${e.info} needs quotes`; help = `Write "${e.info}" with double quotes. JavaScript allows it without them, JSON does not.`; break;
    case 'literal':
      title = `${e.info} is not a JSON value`;
      if (/^(true|false|null)$/i.test(e.info)) help = `JSON is case-sensitive. Write ${e.info.toLowerCase()} in lower case.`;
      else if (e.info === 'None') help = 'This looks like Python. Write null instead of None.';
      else if (/^(undefined|NaN|-?Infinity)$/.test(e.info)) help = 'JSON has no such value. Use null, or put quotes around it.';
      else help = 'If this is text, put double quotes around it.';
      break;
    case 'number': title = 'This number is not valid JSON'; help = NUMBERS[e.info]; break;
    case 'space': title = `Invisible character U+${e.info}`; help = 'This looks like a space or nothing at all, but JSON does not accept it. It often comes from copying a web page or document. Delete it and type a normal space.'; break;
    case 'after-end':
      title = 'Extra content after the end of the JSON';
      help = `The JSON is complete at ${spot}. ` + (/[[{]/.test(e.info) ? 'If this is a JSON Lines file (one JSON value per line), check the lines one at a time or wrap them in [ ] with commas.' : 'Remove what follows, or check for a missing opening bracket.');
      break;
    case 'key': title = 'Expected a key'; help = `Inside { } every item starts with a key in double quotes, but there is ${e.info} here.`; break;
    case 'unexpected': title = `Unexpected ${e.info}`; help = 'This character cannot appear here.'; break;
  }
  // The excerpt: up to 60 characters either side, on the same line.
  const clean = (s: string) => s.replace(/[\t\u0085\u00a0\u00ad\u2000-\u200f\u2028-\u202f\u2060-\u206f\u3000\ufeff]/g, ' ').replace(/[\u0000-\u001f]/g, '');
  let a = Math.max(0, e.pos - 60);
  const cut = Math.max(text.lastIndexOf('\n', e.pos - 1), text.lastIndexOf('\r', e.pos - 1));
  if (e.pos > 0 && cut >= a) a = cut + 1;
  if (text.charCodeAt(a) >= 0xdc00 && text.charCodeAt(a) <= 0xdfff) a++;
  const cp = text.codePointAt(e.pos);
  const atCh = cp === undefined || cp === 10 || cp === 13 ? '' : String.fromCodePoint(cp);
  let b = Math.min(text.length, e.pos + atCh.length + 60);
  const nl = text.slice(e.pos, b).search(/[\r\n]/);
  if (nl >= 0) b = e.pos + nl;
  return { pos: e.pos, ...at, title, help, before: clean(text.slice(a, e.pos)), at: clean(atCh) || ' ', after: clean(text.slice(e.pos + atCh.length, b)) };
}

// ---- Things worth knowing that are not errors ---------------------------------------------------------------

/** Sign, significant digits and exponent, so 1.50, 1.5 and 15e-1 compare equal. */
function canonical(num: string): string {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(num);
  if (!m) return num;
  const all = (m[2] + (m[3] ?? '')).replace(/^0+/, '');
  let z = all.length;
  while (z && all.charCodeAt(z - 1) === 48) z--; // /0+$/ would be slow on a number with many zeros inside
  const digits = all.slice(0, z);
  if (!digits) return '0';
  return `${m[1]}${digits}e${BigInt(m[4] ?? 0) - BigInt((m[3] ?? '').length) + BigInt(all.length - digits.length)}`;
}
/** What JavaScript (and most tools built on it) would turn this number into, or null when the value survives. */
export function changedByJs(num: string): string | null {
  if (num.length <= 15 && !/[eE]/.test(num)) return null;
  const js = String(Number(num));
  return canonical(num) === canonical(js) ? null : js;
}

export interface Notices { big: number[]; bigTotal: number; dup: number[]; dupTotal: number }
/** Finds numbers that JavaScript would change and repeated keys in one object. Keeps the first `cap` of each. */
export function inspect(d: Doc, cap = 1000): Notices {
  const out: Notices = { big: [], bigTotal: 0, dup: [], dupTotal: 0 };
  const { text, kind, start, end, keyStart, keyEnd, count, next } = d;
  const dup = (id: number) => { if (out.dupTotal++ < cap) out.dup.push(id); };
  const hash = new Uint32Array(16), ids = new Uint32Array(16);
  for (let id = 0; id < d.n; id++) {
    const k = kind[id] & KIND;
    if (k === NUM) {
      const s = start[id], e = end[id];
      let test = e - s > 15;
      for (let p = s; !test && p < e; p++) test = (text.charCodeAt(p) | 32) === 101;
      if (test && changedByJs(text.slice(s, e)) !== null && out.bigTotal++ < cap) out.big.push(id);
    } else if (k === OBJ && count[id] > 1) {
      const c = count[id];
      if (c <= 16) {
        // Small objects: compare cheap hashes first, real keys only when hashes match.
        for (let j = 0, ch = id + 1; j < c; j++, ch = next[ch]) {
          let h = 0, raw = true;
          for (let p = keyStart[ch] + 1, e = keyEnd[ch] - 1; p < e; p++) {
            const x = text.charCodeAt(p);
            if (x === 92) { raw = false; break; }
            h = (Math.imul(h, 31) + x) | 0;
          }
          if (!raw) { h = 0; for (const x of keyOf(d, ch).split('')) h = (Math.imul(h, 31) + x.charCodeAt(0)) | 0; }
          hash[j] = h; ids[j] = ch;
          for (let q = 0; q < j; q++) if (hash[q] === hash[j] && keyOf(d, ids[q]) === keyOf(d, ch)) { dup(ch); break; }
        }
      } else {
        const seen = new Set<string>();
        for (let j = 0, ch = id + 1; j < c; j++, ch = next[ch]) {
          const key = keyOf(d, ch);
          if (seen.has(key)) dup(ch); else seen.add(key);
        }
      }
    }
  }
  return out;
}

// ---- JSON Lines -----------------------------------------------------------------------------------------------

/** True when an "extra content" error looks like JSON Lines: a whole value, a line break, then more. */
export const looksLikeLines = (text: string, e: JsonError): boolean => e.code === 'after-end' && /^\s*[\r\n]\s*$/.test(text.slice(e.ref, e.pos));
