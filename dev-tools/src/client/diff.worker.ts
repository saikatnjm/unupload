import { type Diff, type Options, type Row, compare, fold, patch } from '../core/diff.ts';
import { JsonError, explain, parse } from '../core/json-parse.ts';
import { format, sortKeys } from '../core/json-view.ts';
import { serve } from './ui.ts';

let diff: Diff, rows: Row[] = [], exact: (() => Diff) | null = null;
const open = new Set<number>();
let context = 3;
// "\u00e9" and "é" are the same text, so both sides get the same way of writing it.
// A loop, because a regular expression runs out of room on a very long text. The JSON is known to be valid here.
function plain(s: string): string {
  if (!s.includes('\\')) return s;
  let out = '', from = 0;
  for (let i = 0; (i = s.indexOf('"', i)) >= 0;) {
    let e = i + 1, esc = false;
    for (let c; (c = s.charCodeAt(e)) !== 34; e++) if (c === 92) { esc = true; e++; }
    e++;
    if (esc) { out += s.slice(from, i) + JSON.stringify(JSON.parse(s.slice(i, e))); from = e; }
    i = e;
  }
  return out + s.slice(from);
}
/** Keys that count as the same with these options must land in the same place on both sides. */
const tidy = (s: string, o: Options) => {
  parse(s);
  const norm = (k: string) => { if (o.ignoreSpace) k = k.replace(/\s+/g, ' ').trim(); return o.ignoreCase ? k.toLowerCase() : k; };
  return [...format(parse(sortKeys(parse(plain(s)), o.ignoreCase || o.ignoreSpace ? norm : undefined)), '  ')].join('');
};
serve({
  load({ left, right, json, ...o }: { left: string; right: string; json: boolean } & Options) {
    const t = performance.now();
    if (json) for (const side of ['left', 'right'] as const) {
      try { if (side === 'left') left = tidy(left, o); else right = tidy(right, o); }
      catch (e) { if (e instanceof JsonError) { const x = explain(side === 'left' ? left : right, e); return { ok: false, side, error: x }; } throw e; }
    }
    // When an item is added at the end of a list, the line before it gains a comma. That is not a change of the data, but a patch needs it.
    exact = json ? () => compare(left, right, o) : null;
    diff = compare(left, right, { ...o, ignoreComma: json }); open.clear(); rows = fold(diff.rows, context, open);
    return { ok: true, rows: rows.length, added: diff.added, removed: diff.removed, ms: performance.now() - t };
  },
  rows([a, b]: [number, number]) { return rows.slice(a, b); },
  open(id: number) { open.add(id); rows = fold(diff.rows, context, open); return rows.length; },
  all(show: boolean) { context = show ? Infinity : 3; open.clear(); rows = show ? diff.rows : fold(diff.rows, 3, open); return rows.length; },
  change({ from, step }: { from: number; step: number }) {
    // The first row of the next or previous block of changes.
    const at = (i: number) => rows[i] && (rows[i].kind === '+' || rows[i].kind === '-'), first = (i: number) => at(i) && !at(i - 1);
    for (let k = 1, i = from; k <= rows.length; k++) { i = (i + step + rows.length) % rows.length; if (first(i)) return i; }
    return -1;
  },
  patch(name?: string) { return patch(exact ? exact() : diff, 3, name); },
});
