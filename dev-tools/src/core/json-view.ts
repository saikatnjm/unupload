// Output, folding, search and paths on top of the token table from json-parse.ts.
import { type Doc, ARR, KIND, NUM, OBJ, STR, VAL_ESC, changedByJs, depthOf, isContainer, keyOf, rawKey } from './json-parse.ts';

/** Largest result we try to build, in characters. */
export const MAX_OUTPUT = 1_000_000_000;

/** Exact length of the formatted text, without building it. indent = characters per level. */
export function formattedLength(d: Doc, indent: number): number {
  let size = 0, depth = 0, cur = -1;
  for (let i = 0; i < d.n; i++) {
    while (cur >= 0 && d.next[cur] <= i) { cur = d.parent[cur]; depth--; size += 2 + depth * indent; } // newline + indent + bracket
    if (i) size += 1 + depth * indent + (i > cur + 1 ? 1 : 0);
    if (d.keyEnd[i]) size += d.keyEnd[i] - d.keyStart[i] + 2;
    if (isContainer(d, i)) { if (d.count[i]) { size += 1; cur = i; depth++; } else size += 2; }
    else size += d.end[i] - d.start[i];
  }
  while (cur >= 0) { cur = d.parent[cur]; depth--; size += 2 + depth * indent; }
  return size;
}

/** Formatted text in chunks. indent '' gives minified output. Every token is copied from the source as it was. */
export function* format(d: Doc, indent: string, root = 0): Generator<string> {
  const { text, next, parent, keyStart, keyEnd, start, end, count } = d;
  const pads: string[] = [];
  const nl = (k: number) => (indent === '' ? '' : k < 200 ? (pads[k] ??= '\n' + indent.repeat(k)) : '\n' + indent.repeat(k));
  const colon = indent === '' ? ':' : ': ';
  const close = (id: number) => ((d.kind[id] & KIND) === OBJ ? '}' : ']');
  const stop = parent[root], last = next[root];
  let buf = '', depth = 0, cur = stop;
  for (let i = root; i < last; i++) {
    while (cur !== stop && next[cur] <= i) { buf += nl(--depth) + close(cur); cur = parent[cur]; }
    if (i > root) buf += (i > cur + 1 ? ',' : '') + nl(depth);
    if (keyEnd[i] && i > root) buf += text.slice(keyStart[i], keyEnd[i]) + colon;
    if (isContainer(d, i)) {
      if (count[i]) { buf += (d.kind[i] & KIND) === OBJ ? '{' : '['; cur = i; depth++; }
      else buf += (d.kind[i] & KIND) === OBJ ? '{}' : '[]';
    } else buf += text.slice(start[i], end[i]);
    if (buf.length > 65536) { yield buf; buf = ''; }
  }
  while (cur !== stop) {
    buf += nl(--depth) + close(cur); cur = parent[cur];
    if (buf.length > 65536) { yield buf; buf = ''; }
  }
  yield buf;
}

/** The same document as compact text with the keys of every object in A to Z order. Values, repeated keys and list order stay as they are.
 *  `norm` says which keys count as the same; those keep the order of their exact spelling. */
export function sortKeys(d: Doc, norm?: (key: string) => string): string {
  const out: string[] = [], stack: { kids: number[]; at: number; close: string }[] = [];
  const emit = (id: number) => {
    if (d.keyEnd[id]) out.push(rawKey(d, id), ':');
    if (!isContainer(d, id)) { out.push(d.text.slice(d.start[id], d.end[id])); return; }
    const obj = (d.kind[id] & KIND) === OBJ, kids: number[] = [];
    for (let c = id + 1, k = 0; k < d.count[id]; k++, c = d.next[c]) kids.push(c);
    if (obj && kids.length > 1) {
      const keys = new Map(kids.map((c) => [c, keyOf(d, c)])), same = norm && new Map(kids.map((c) => [c, norm(keys.get(c)!)]));
      const by = (m: Map<number, string>, a: number, b: number) => { const x = m.get(a)!, y = m.get(b)!; return x < y ? -1 : x > y ? 1 : 0; };
      kids.sort((a, b) => (same && by(same, a, b)) || by(keys, a, b) || a - b);
    }
    out.push(obj ? '{' : '['); stack.push({ kids, at: 0, close: obj ? '}' : ']' });
  };
  emit(0);
  while (stack.length) {
    const t = stack[stack.length - 1];
    if (t.at === t.kids.length) { out.push(t.close); stack.pop(); continue; }
    if (t.at) out.push(',');
    emit(t.kids[t.at++]);
  }
  return out.join('');
}

export type Mode = 'text' | 'tree';
export interface Row {
  id: number; close: boolean; line: number; depth: number; key: string | null; index: number;
  kind: number; value: string; more: number; count: number; open: boolean; comma: boolean; hit: boolean; warn: string;
  nth: number; of: number; // place among its brothers, 0 when that would take long to count
}

const CUT = 400; // longest piece of a value shown in one row

export class View {
  d: Doc; mode: Mode = 'text'; open: Uint8Array; rows = new Int32Array(0); size = 0;
  dup: Set<number>; hits = new Uint32Array(0); hitSet: Set<number> | null = null;
  constructor(d: Doc, dup: number[]) {
    this.d = d;
    this.dup = new Set(dup);
    this.open = new Uint8Array(d.n).fill(1);
    this.rebuild();
  }
  /** Lists the visible rows. A closing bracket is stored as the bitwise complement of its node id. */
  rebuild(): void {
    const { n, next, parent, count } = this.d, text = this.mode === 'text';
    const max = n + (text ? this.d.lines[n] : 0);
    if (this.rows.length < max) this.rows = new Int32Array(max);
    const rows = this.rows, open = this.open;
    let k = 0, cur = -1;
    for (let i = 0; i < n;) {
      if (text) while (cur >= 0 && next[cur] <= i) { rows[k++] = ~cur; cur = parent[cur]; }
      rows[k++] = i;
      if (count[i]) { if (open[i]) { if (text) cur = i; i++; } else i = next[i]; } else i++;
    }
    if (text) while (cur >= 0) { rows[k++] = ~cur; cur = parent[cur]; }
    this.size = k;
  }
  setMode(m: Mode): void { if (m !== this.mode) { this.mode = m; this.rows = new Int32Array(0); this.rebuild(); } }
  toggle(id: number, deep = false): void {
    const v = this.open[id] ? 0 : 1;
    if (deep) this.open.fill(v, id, this.d.next[id]); else this.open[id] = v;
    this.rebuild();
  }
  /** Opens containers above `level` and closes the rest. Infinity opens everything. */
  expand(level: number): void {
    const { n, next, parent } = this.d;
    if (level === Infinity) this.open.fill(1);
    else for (let i = 0, cur = -1, depth = 0; i < n; i++) {
      while (cur >= 0 && next[cur] <= i) { cur = parent[cur]; depth--; }
      this.open[i] = depth < level ? 1 : 0;
      if (this.d.count[i]) { cur = i; depth++; }
    }
    this.rebuild();
  }
  /** Opens every parent of a node and returns its row number. */
  reveal(id: number): number {
    let changed = false;
    for (let p = this.d.parent[id]; p >= 0; p = this.d.parent[p]) if (!this.open[p]) { this.open[p] = 1; changed = true; }
    if (changed) this.rebuild();
    return this.rows.indexOf(id);
  }
  row(r: number): Row {
    const d = this.d, v = this.rows[r], close = v < 0, id = close ? ~v : v;
    const depth = depthOf(d, id), k = d.kind[id] & KIND, box = k <= ARR, p = d.parent[id];
    const line = close ? d.next[id] + d.lines[d.next[id]] - depth : id + d.lines[id] - depth + 1;
    let e = d.end[id], more = 0;
    if (!box && e - d.start[id] > CUT) { more = e - d.start[id] - CUT; e = d.start[id] + CUT; }
    let key: string | null = null;
    if (d.keyEnd[id] && !close) { key = rawKey(d, id); if (key.length > CUT) key = key.slice(0, CUT) + '…"'; }
    let warn = '';
    if (!close) {
      if (this.dup.has(id)) warn = 'Repeated key: this object already has it';
      if (k === NUM && !more) { const js = changedByJs(d.text.slice(d.start[id], e)); if (js !== null) warn = `Kept exactly. JavaScript would read it as ${js}`; }
    }
    let nth = 0;
    if (!close && p >= 0) {
      if (!d.keyEnd[id]) nth = d.keyStart[id] + 1;
      else { let i = p + 1, c = 1; while (i !== id && c < 1000) { i = d.next[i]; c++; } if (i === id) nth = c; }
    }
    return {
      id, close, line, depth, key, index: p >= 0 && !d.keyEnd[id] ? d.keyStart[id] : -1, kind: k,
      value: box ? '' : d.text.slice(d.start[id], e), more, count: d.count[id], open: !!this.open[id],
      comma: p >= 0 && d.next[id] < d.next[p], hit: !close && this.isHit(id), warn, nth, of: p >= 0 ? d.count[p] : 1,
    };
  }
  isHit(id: number): boolean {
    let a = 0, b = this.hits.length;
    while (a < b) { const m = (a + b) >> 1; if (this.hits[m] < id) a = m + 1; else b = m; }
    return this.hits[a] === id;
  }
  /** Finds nodes whose key or simple value contains the text. Escaped text (\u00e9, \n) is matched as decoded text. */
  search(q: string, matchCase = false): number {
    const d = this.d, out: number[] = [];
    if (q) {
      const src = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags = matchCase ? 'u' : 'iu';
      const all = new RegExp(src, 'g' + flags), one = new RegExp(src, flags);
      const from = (i: number) => (d.keyEnd[i] ? d.keyStart[i] : d.start[i]);
      const escaped = (i: number) => d.text.slice(d.keyStart[i], d.keyEnd[i]).includes('\\');
      // Fast path: let the regex engine scan the raw text, then map each match back to its node.
      for (let m; (m = all.exec(d.text));) {
        const p = m.index, end = p + m[0].length;
        let a = 0, b = d.n;
        while (a < b) { const mid = (a + b) >> 1; if (from(mid) <= p) a = mid + 1; else b = mid; }
        const id = a - 1;
        if (id < 0) continue;
        const inKey = d.keyEnd[id] > 0 && end <= d.keyEnd[id];
        const inVal = !isContainer(d, id) && p >= d.start[id] && end <= d.end[id];
        if ((inKey && !escaped(id)) || (inVal && !(d.kind[id] & VAL_ESC))) {
          if (out[out.length - 1] !== id) out.push(id);
          all.lastIndex = inKey ? Math.max(end, isContainer(d, id) ? end : d.start[id]) : d.end[id];
        } else all.lastIndex = p + ((d.text.codePointAt(p) ?? 0) > 0xffff ? 2 : 1);
      }
      if (d.text.includes('\\')) {
        const extra: number[] = [];
        for (let i = 0; i < d.n; i++) {
          if ((d.keyEnd[i] && escaped(i) && one.test(keyOf(d, i))) ||
              (d.kind[i] & VAL_ESC && one.test(JSON.parse(d.text.slice(d.start[i], d.end[i])) as string))) extra.push(i);
        }
        if (extra.length) { const s = [...new Set(out.concat(extra))].sort((x, y) => x - y); this.hits = Uint32Array.from(s); return s.length; }
      }
    }
    this.hits = Uint32Array.from(out);
    return out.length;
  }
}

export type PathStyle = 'jsonpath' | 'js' | 'pointer' | 'jq';
export function pathOf(d: Doc, id: number, style: PathStyle): string {
  const parts: string[] = [];
  for (let i = id; d.parent[i] >= 0; i = d.parent[i]) {
    const isKey = d.keyEnd[i] > 0, key = isKey ? keyOf(d, i) : String(d.keyStart[i]);
    if (style === 'pointer') parts.push('/' + key.replace(/~/g, '~0').replace(/\//g, '~1'));
    else if (!isKey) parts.push(`[${key}]`);
    else if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) parts.push('.' + key);
    else if (style === 'jsonpath') parts.push(`['${JSON.stringify(key).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'")}']`);
    else parts.push(`[${JSON.stringify(key)}]`);
  }
  const path = parts.reverse().join('');
  if (style === 'jsonpath') return '$' + path;
  if (style === 'js') return 'data' + path;
  if (style === 'jq') return path.startsWith('.') ? path : '.' + path;
  return path;
}
/** The value as it appears in the source (containers are re-indented). */
export function valueOf(d: Doc, id: number, indent: string): string {
  return isContainer(d, id) ? [...format(d, indent, id)].join('') : d.text.slice(d.start[id], d.end[id]);
}
export const isString = (d: Doc, id: number) => (d.kind[id] & KIND) === STR;
