// Runs a JavaScript regular expression over a text and keeps only positions, so a million matches stay cheap.
// A match is found again from the same starting place when its groups are needed, which always gives the same match.
export const FLAGS = 'imsuv', MAX = 1_000_000;
export interface Found { re: RegExp; text: string; from: Uint32Array; start: Uint32Array; end: Uint32Array; count: number; more: boolean; groups: (string | null)[]; lines: Uint32Array }

/** Splits /pattern/flags as copied from code. Null if the text is a bare pattern. */
export function literal(s: string): { pattern: string; flags: string } | null {
  const m = /^\/((?:[^\\/[\r\n]|\\.|\[(?:[^\]\\\r\n]|\\.)*\])+)\/([dgimsuvy]*)$/.exec(s.trim());
  return m && new Set(m[2]).size === m[2].length && !(m[2].includes('u') && m[2].includes('v')) ? { pattern: m[1], flags: m[2] } : null;
}
/** The names of the capturing groups in order, null for one without a name. */
export function groupNames(pattern: string): (string | null)[] {
  const out: (string | null)[] = [];
  for (let i = 0, set = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '\\') i++;
    else if (c === '[') set = set || 1;
    else if (c === ']') set = 0;
    else if (c === '(' && !set) {
      if (pattern[i + 1] !== '?') out.push(null);
      else { const m = /^\?<([^=!>][^>]*)>/.exec(pattern.slice(i + 1, i + 200)); if (m) out.push(m[1]); }
    }
  }
  return out;
}
function starts(text: string): Uint32Array {
  let n = 1; for (let i = -1; (i = text.indexOf('\n', i + 1)) >= 0;) n++;
  const out = new Uint32Array(n); let k = 1;
  for (let i = -1; (i = text.indexOf('\n', i + 1)) >= 0;) out[k++] = i + 1;
  return out;
}
export function find(pattern: string, flags: string, text: string, all: boolean): Found {
  const re = new RegExp(pattern, flags.replace(/[gyd]/g, '') + 'g'), wide = re.unicode || re.unicodeSets === true;
  const size = new RegExp(pattern + '|', re.flags).exec('')!.length - 1, names = groupNames(pattern);
  let cap = 1024, from = new Uint32Array(cap), start = new Uint32Array(cap), end = new Uint32Array(cap), n = 0, more = false;
  const grow = (a: Uint32Array) => { const b = new Uint32Array(cap); b.set(a); return b; };
  for (let at = 0; at <= text.length;) {
    re.lastIndex = at;
    const m = re.exec(text);
    if (!m) break;
    if (n === MAX) { more = true; break; }
    if (n === cap) { cap *= 2; from = grow(from); start = grow(start); end = grow(end); }
    from[n] = at; start[n] = m.index; end[n] = re.lastIndex; n++;
    if (!all) break;
    // After an empty match the search moves on by one character, as JavaScript does.
    at = re.lastIndex > m.index ? re.lastIndex : m.index + (wide && text.codePointAt(m.index)! > 0xffff ? 2 : 1);
  }
  return { re, text, from, start, end, count: n, more, groups: names.length === size ? names : Array(size).fill(null), lines: starts(text) };
}
/** The last index in a sorted list whose value is at most x. */
function below(a: Uint32Array, n: number, x: number): number { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] <= x) lo = m + 1; else hi = m; } return lo - 1; }
export const place = (f: Found, pos: number): { line: number; col: number } => { const l = below(f.lines, f.lines.length, pos); return { line: l + 1, col: pos - f.lines[l] + 1 }; };

export interface Line { no: number; text: string; skip: number; cut: number; // skip, cut: characters left out before and after
  marks: [number, number, number][] } // marks: start, end, match number
/** Lines of the text with the parts that match. */
export function lineRows(f: Found, a: number, b: number, focus = -1, longest = 2000): Line[] {
  const out: Line[] = [];
  for (let l = a; l < b; l++) {
    const first = f.lines[l], e = l + 1 < f.lines.length ? f.lines[l + 1] - 1 : f.text.length, want = focus >= 0 ? f.start[focus] : -1;
    // A very long line is shown from its start, or from shortly before the match that was asked for.
    const s = want >= first + longest && want <= e ? want - 200 : first, stop = Math.min(e, s + longest), marks: Line['marks'] = [];
    // Start at the last match that begins at or before this line, since it may reach into it.
    for (let k = Math.max(0, below(f.start, f.count, s) - 1); k < f.count && f.start[k] <= stop; k++) {
      const x = Math.max(f.start[k], s), y = Math.min(f.end[k], stop);
      if (f.end[k] < s || (f.end[k] === s && f.start[k] < s)) continue;
      // A match that is only a line break gets a mark at the end of its line.
      if (y > x || f.start[k] === f.end[k] || (f.start[k] === e && stop === e)) marks.push([x - s, y - s, k]);
    }
    out.push({ no: l + 1, text: f.text.slice(s, stop), skip: s - first, cut: e - stop, marks });
  }
  return out;
}
export interface Item { match: number; group: number; name: string | null; value: string | null; length: number; line: number; col: number }
/** The list view: one row per match, then one per group. */
export function listRows(f: Found, a: number, b: number, longest = 500): Item[] {
  const out: Item[] = [], per = f.groups.length + 1;
  let m: RegExpExecArray | null = null, have = -1;
  for (let r = a; r < b; r++) {
    const k = Math.floor(r / per), g = r % per;
    if (have !== k) { f.re.lastIndex = f.from[k]; m = f.re.exec(f.text); have = k; }
    const v = m![g] as string | undefined, p = place(f, f.start[k]);
    out.push({ match: k, group: g, name: g ? f.groups[g - 1] : null, value: v === undefined ? null : v.slice(0, longest), length: v?.length ?? 0, line: p.line, col: p.col });
  }
  return out;
}
/** \n, \t and \\ in the replacement box mean a line break, a tab and a backslash, because the box holds one line. */
export const unescape = (s: string): string => s.replace(/\\([nt\\])/g, (_, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : '\\'));
export function replace(pattern: string, flags: string, text: string, all: boolean, by: string): string {
  return text.replace(new RegExp(pattern, flags.replace(/[gyd]/g, '') + (all ? 'g' : '')), unescape(by));
}
/** Splits a pattern into escapes, character classes and the rest, so that each is only judged where it means something. */
function pieces(pattern: string, nested: boolean): { rest: string; escapes: string[]; sets: string[] } {
  const escapes: string[] = [], sets: string[] = [], esc = /\\(?:[pPxug]\{[^}]*\}|g<[^>]*>|[\s\S])/y;
  let rest = '', deep = 0, from = 0;
  for (let i = 0; i < pattern.length;) {
    const c = pattern[i]; esc.lastIndex = i;
    const e = c === '\\' ? esc.exec(pattern)?.[0] : undefined, n = e?.length ?? 1;
    if (e) escapes.push(e);
    else if (c === '[' && (!deep || nested)) { if (!deep++) from = i; }
    else if (c === ']' && deep && !--deep) { sets.push(pattern.slice(from, i + 1)); rest += '\u0001'.repeat(i + 1 - from); i += n; continue; }
    if (!deep) rest += e ? '\u0001'.repeat(n) : c;
    i += n;
  }
  return { rest, escapes, sets };
}
/** Syntax from other languages that JavaScript refuses, or worse, quietly reads as something else. */
export function hints(pattern: string, flags = ''): string[] {
  const strict = /[uv]/.test(flags), { rest, escapes, sets } = pieces(pattern, flags.includes('v')), out: string[] = []; // with u or v, unknown escapes are errors
  const esc = (r: RegExp) => escapes.some((e) => r.test(e)), plain = strict ? 'They are errors here.' : 'Here they are read as plain letters.';
  if (/\(\?P[<=]/.test(rest)) out.push('(?P<name>…) is Python syntax. In JavaScript write (?<name>…), and \\k<name> to refer to it.');
  if (/\(\?(?:R|[+-]?\d+|&\w+|P>\w+)\)/.test(rest)) out.push('JavaScript patterns cannot call themselves or another group, as (?R) or (?1) do elsewhere.');
  if (/\(\?[imsxuUJnaL-]+\)/.test(rest)) out.push('Flags inside the pattern, such as (?i), do not work in JavaScript. Use the options instead.');
  if (/\(\?(?:#|\||'|\()/.test(rest)) out.push("Comments (?#…), branch reset (?|…), conditions (?(1)…) and (?'name'…) do not exist in JavaScript.");
  if (/\(\?>/.test(rest) || /(?:[*+?]|\{\d+(?:,\d*)?\})\+/.test(rest)) out.push('Atomic groups (?>…) and possessive quantifiers such as a++ do not exist in JavaScript.');
  if (esc(/^\\[AZz]$/)) out.push(`\\A, \\Z and \\z mean the start or end of the text in other languages, but not in JavaScript. ${plain} Use ^ and $ with the "each line" option off.`);
  if (esc(/^\\[hHRKQEGXNea]$/)) out.push(`\\h, \\R, \\K, \\Q…\\E, \\G, \\X, \\N, \\e and \\a do not exist in JavaScript. ${plain}`);
  if (esc(/^\\g/)) out.push('\\g is not JavaScript. Write \\1 for the first group, or \\k<name>.');
  if (sets.some((x) => /\[:\^?\w+:\]?/.test(x))) out.push('[:alpha:] and similar classes do not exist in JavaScript. Use a range such as [A-Za-z], or \\p{L} with the Unicode option.');
  if (!flags.includes('v') && sets.some((x) => /&&\[/.test(x))) out.push('&& inside [ ] only works with the "Unicode sets" option.');
  if (esc(/^\\[pP]$/)) out.push('Write \\p{L} with braces. JavaScript does not accept \\pL.');
  if (!strict && esc(/^\\[pP]\{/)) out.push('\\p{…} only works with the Unicode option. Without it, it means the letter p and the characters after it.');
  if (esc(/^\\x\{/)) out.push('\\x{…} is not JavaScript. Write \\u{…} with the Unicode option.');
  if (!strict && esc(/^\\u\{/)) out.push('\\u{…} only works with the Unicode option.');
  return out;
}
