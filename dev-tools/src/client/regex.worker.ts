import { type Found, find, lineRows, listRows, place, replace } from '../core/regex.ts';
import { serve } from './ui.ts';

export interface RegexArg { pattern: string; flags: string; text: string; all: boolean; by: string | null }
let f: Found | null = null, out = '';
const need = () => { if (!f) throw new Error('nothing loaded'); return f; };
serve({
  ready: () => true,
  run({ pattern, flags, text, all, by }: RegexArg) {
    f = null; out = '';
    const t = performance.now(), found = find(pattern, flags, text, all);
    if (by !== null) out = replace(pattern, flags, text, all, by);
    f = found;
    return { count: f.count, more: f.more, groups: f.groups.length, lines: f.lines.length, ms: performance.now() - t, preview: out.slice(0, 200_000), length: out.length };
  },
  lines: ([a, b, focus]: [number, number, number]) => lineRows(need(), a, b, focus),
  list: ([a, b]: [number, number]) => listRows(need(), a, b),
  where: (k: number) => place(need(), need().start[k]).line - 1,
  matches() { const x = need(), all: string[] = []; for (let k = 0; k < x.count; k++) all.push(x.text.slice(x.start[k], x.end[k])); return all.join('\n'); },
  result: () => out,
});
