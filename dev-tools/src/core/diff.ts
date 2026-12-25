// Line and word comparison: Myers' algorithm in linear space, with a limit so very different texts still finish quickly.

/** Marks which items of a and b have no partner. 1 = removed (a) or added (b). */
export function diffIds(a: Int32Array, b: Int32Array, cap = 0, budget = { left: 4e7 }): [Uint8Array, Uint8Array] {
  const da = new Uint8Array(a.length), db = new Uint8Array(b.length);
  // Items that never appear on the other side cannot match. Taking them out first makes the common slow case fast.
  const inA = new Set(a), inB = new Set(b), ia: number[] = [], ib: number[] = [];
  a.forEach((v, i) => { if (inB.has(v)) ia.push(i); else da[i] = 1; });
  b.forEach((v, i) => { if (inA.has(v)) ib.push(i); else db[i] = 1; });
  const x = Int32Array.from(ia, (i) => a[i]), y = Int32Array.from(ib, (i) => b[i]);
  const max = x.length + y.length + 3, vf = new Int32Array(2 * max + 1), vb = new Int32Array(2 * max + 1), limit = cap || Math.max(1024, Math.ceil(Math.sqrt(max)) * 4);
  const work: [number, number, number, number][] = [[0, x.length, 0, y.length]];
  while (work.length) {
    let [a0, a1, b0, b1] = work.pop()!;
    while (a0 < a1 && b0 < b1 && x[a0] === y[b0]) { a0++; b0++; }
    while (a0 < a1 && b0 < b1 && x[a1 - 1] === y[b1 - 1]) { a1--; b1--; }
    if (a0 === a1) { while (b0 < b1) db[ib[b0++]] = 1; continue; }
    if (b0 === b1) { while (a0 < a1) da[ia[a0++]] = 1; continue; }
    const [mx, my] = middle(x, y, a0, a1, b0, b1, vf, vb, max, budget.left > 0 ? limit : Math.min(limit, 48), budget);
    work.push([a0, mx, b0, my], [mx, a1, my, b1]);
  }
  return [da, db];
}
/** A point on a shortest path (or, past the limit, on a good one) that splits the problem in two. */
function middle(x: Int32Array, y: Int32Array, a0: number, a1: number, b0: number, b1: number, vf: Int32Array, vb: Int32Array, off: number, limit: number, budget: { left: number }): [number, number] {
  const n = a1 - a0, m = b1 - b0, delta = n - m, odd = (delta & 1) !== 0;
  vf[off + 1] = 0; vb[off + 1] = 0;
  for (let d = 0; ; d++) {
    budget.left -= d; // once the total work is used up, later splits are found with much less searching
    for (let k = -d; k <= d; k += 2) {
      if (k < -m || k > n) continue;
      let i = k === -d || (k !== d && vf[off + k - 1] < vf[off + k + 1]) ? vf[off + k + 1] : vf[off + k - 1] + 1;
      if (i > n) i = n;
      let j = i - k;
      while (i < n && j < m && j >= 0 && x[a0 + i] === y[b0 + j]) { i++; j++; }
      vf[off + k] = i;
      const r = delta - k;
      if (odd && r > -d && r < d && i + vb[off + r] >= n) return safe(i, j);
    }
    for (let k = -d; k <= d; k += 2) {
      if (k < -m || k > n) continue;
      let i = k === -d || (k !== d && vb[off + k - 1] < vb[off + k + 1]) ? vb[off + k + 1] : vb[off + k - 1] + 1;
      if (i > n) i = n;
      let j = i - k;
      while (i < n && j < m && j >= 0 && x[a1 - 1 - i] === y[b1 - 1 - j]) { i++; j++; }
      vb[off + k] = i;
      const r = delta - k;
      if (!odd && r >= -d && r <= d && i + vf[off + r] >= n) return safe(n - i, m - j);
    }
    if (d >= limit) {
      let best = -1, bi = 0, bj = 0;
      for (let k = -d; k <= d; k += 2) { if (k < -m || k > n) continue; const i = Math.min(vf[off + k], n), j = i - k; if (j >= 0 && j <= m && i + j > best) { best = i + j; bi = i; bj = j; } }
      return safe(bi, bj);
    }
  }
  function safe(i: number, j: number): [number, number] {
    i = Math.max(0, Math.min(n, i)); j = Math.max(0, Math.min(m, j));
    if ((i === 0 && j === 0) || (i === n && j === m)) return n >= m ? [a0 + (n >> 1 || 1), b0] : [a0, b0 + (m >> 1 || 1)]; // always make progress
    return [a0 + i, b0 + j];
  }
}

export interface Options { ignoreCase: boolean; ignoreSpace: boolean; ignoreComma?: boolean } // ignoreComma: a comma at the end of a line, for formatted JSON
export interface Row { kind: ' ' | '-' | '+' | '…'; a: number; b: number; text: string; marks: [number, number][]; hidden: number }
export interface Diff { a: string[]; b: string[]; endA: boolean; endB: boolean; // end: the text finishes with a line break
  rows: Row[]; added: number; removed: number }

const intern = (lists: string[][]): Int32Array[] => { const ids = new Map<string, number>(); return lists.map((l) => Int32Array.from(l, (s) => { let i = ids.get(s); if (i === undefined) ids.set(s, (i = ids.size)); return i; })); };
export const splitLines = (s: string): string[] => { const l = s.split(/\r\n|\r|\n/); if (l[l.length - 1] === '') l.pop(); return l; };
const WORDS = /[\p{L}\p{N}_]+|\s+|[^\p{L}\p{N}_\s]/gu;

/** Character ranges that differ between two lines, or nothing when they have little in common. */
export function wordMarks(a: string, b: string, budget = { left: 4e7 }): [[number, number][], [number, number][]] {
  if (a.length + b.length > 5000 || budget.left <= 0) return [[], []];
  const wa = a.match(WORDS) ?? [], wb = b.match(WORDS) ?? [], [x, y] = intern([wa, wb]), [da, db] = diffIds(x, y, 0, budget);
  let same = 0;
  wa.forEach((w, i) => { if (!da[i] && w.trim()) same += w.length; });
  if (same * 3 < Math.min(a.trim().length, b.trim().length)) return [[], []];
  const ranges = (w: string[], d: Uint8Array) => { const out: [number, number][] = []; let at = 0; w.forEach((s, i) => { if (d[i]) { const l = out[out.length - 1]; if (l && l[1] === at) l[1] += s.length; else out.push([at, at + s.length]); } at += s.length; }); return out; };
  return [ranges(wa, da), ranges(wb, db)];
}

export function compare(left: string, right: string, o: Options): Diff {
  const a = splitLines(left), b = splitLines(right);
  const norm = (s: string) => { if (o.ignoreComma && s.endsWith(',')) s = s.slice(0, -1); if (o.ignoreSpace) s = s.replace(/\s+/g, ' ').trim(); return o.ignoreCase ? s.toLowerCase() : s; };
  const [x, y] = intern([a.map(norm), b.map(norm)]), [da, db] = diffIds(x, y), rows: Row[] = [], budget = { left: 2e7 }; // for the marks of all lines together
  let i = 0, j = 0, added = 0, removed = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && !da[i] && !db[j]) { rows.push({ kind: ' ', a: i + 1, b: j + 1, text: b[j], marks: [], hidden: 0 }); i++; j++; continue; }
    const i0 = i, j0 = j;
    while (i < a.length && da[i]) i++;
    while (j < b.length && db[j]) j++;
    const pairs = Math.min(i - i0, j - j0), marks: ReturnType<typeof wordMarks>[] = [];
    for (let k = 0; k < pairs; k++) marks.push(wordMarks(a[i0 + k], b[j0 + k], budget));
    for (let k = i0; k < i; k++) rows.push({ kind: '-', a: k + 1, b: 0, text: a[k], marks: marks[k - i0]?.[0] ?? [], hidden: 0 });
    for (let k = j0; k < j; k++) rows.push({ kind: '+', a: 0, b: k + 1, text: b[k], marks: marks[k - j0]?.[1] ?? [], hidden: 0 });
    removed += i - i0; added += j - j0;
  }
  const ends = (s: string) => s === '' || /[\r\n]$/.test(s);
  return { a, b, endA: ends(left), endB: ends(right), rows, added, removed };
}
/** Hides long unchanged stretches. `open` holds the first left line of stretches to show in full. */
export function fold(rows: Row[], context: number, open: Set<number>): Row[] {
  const out: Row[] = [];
  for (let i = 0; i < rows.length;) {
    if (rows[i].kind !== ' ') { out.push(rows[i++]); continue; }
    const id = rows[i].a;
    let e = i;
    while (e < rows.length && rows[e].kind === ' ') e++;
    const s = i === 0 ? i : i + context, t = e === rows.length ? e : e - context;
    if (t - s < 4 || open.has(id)) for (; i < e; i++) out.push(rows[i]);
    else {
      for (; i < s; i++) out.push(rows[i]);
      out.push({ kind: '…', a: id, b: 0, text: '', marks: [], hidden: t - s });
      for (i = t; i < e; i++) out.push(rows[i]);
    }
  }
  return out;
}
/** A unified patch that tools such as git and patch can read. git looks for the file by the name in it. */
export function patch(d: Diff, context = 3, name = 'file'): string {
  if (!/^[\w+@-][\w.+@-]*$/.test(name)) name = 'file'; // git quotes other names in its own way
  const out: string[] = [`--- a/${name}`, `+++ b/${name}`], r: Row[] = [];
  // Unchanged lines are given as the first text has them, so the patch applies to it even when case or spacing is ignored.
  // A line that ends the file without a line break on one side only counts as changed. Within a change, removed lines come first.
  let plus: Row[] = [];
  for (const x of d.rows) {
    const split = x.kind === ' ' && (x.a === d.a.length && !d.endA) !== (x.b === d.b.length && !d.endB);
    if (x.kind === '+') plus.push(x);
    else if (split) { r.push({ ...x, kind: '-', b: 0, text: d.a[x.a - 1] }); plus.push({ ...x, kind: '+', a: 0 }); }
    else { if (x.kind === ' ') { for (const y of plus) r.push(y); plus = []; } r.push(x.kind === ' ' ? { ...x, text: d.a[x.a - 1] } : x); }
  }
  for (const x of plus) r.push(x);
  for (let i = 0; i < r.length;) {
    if (r[i].kind === ' ') { i++; continue; }
    const s = Math.max(0, i - context);
    let last = i, e = i;
    while (e < r.length && e - last <= context * 2) { if (r[e].kind !== ' ') last = e; e++; }
    e = Math.min(r.length, last + 1 + context);
    let a0 = 0, b0 = 0, an = 0, bn = 0;
    for (let k = s; k < e; k++) { if (r[k].kind !== '+') { an++; a0 ||= r[k].a; } if (r[k].kind !== '-') { bn++; b0 ||= r[k].b; } }
    if (!an) for (let k = s; k >= 0; k--) if (r[k].a) { a0 = r[k].a; break; }
    if (!bn) for (let k = s; k >= 0; k--) if (r[k].b) { b0 = r[k].b; break; }
    out.push(`@@ -${a0},${an} +${b0},${bn} @@`);
    for (let k = s; k < e; k++) {
      out.push(r[k].kind + r[k].text);
      if ((r[k].kind !== '+' && r[k].a === d.a.length && !d.endA) || (r[k].kind !== '-' && r[k].b === d.b.length && !d.endB)) out.push('\\ No newline at end of file');
    }
    i = e;
  }
  return out.length > 2 ? out.join('\n') + '\n' : '';
}
