// Caption formats. Segments are in seconds.
import type { Segment } from './whisper-client';

const pad = (n: number, w = 2) => String(n).padStart(w, '0');
function stamp(s: number, sep: ',' | '.') {
  const ms = Math.round(s * 1000);
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}${sep}${pad(ms % 1000, 3)}`;
}

export const toSRT = (s: Segment[]) => s.map((c, i) => `${i + 1}\n${stamp(c.start, ',')} --> ${stamp(c.end, ',')}\n${c.text}\n`).join('\n');
export const toVTT = (s: Segment[]) => 'WEBVTT\n\n' + s.map((c) => `${stamp(c.start, '.')} --> ${stamp(c.end, '.')}\n${c.text}\n`).join('\n');

/** Plain text: join segments into paragraphs, breaking on pauses over 2 s. */
export function toTXT(s: Segment[]): string {
  let out = '', prevEnd = 0;
  for (const c of s) {
    out += (out ? (c.start - prevEnd > 2 ? '\n\n' : ' ') : '') + c.text;
    prevEnd = c.end;
  }
  return out + '\n';
}

type Piece = { t: string; sp: boolean }; // sp: a space goes before it
const NO_SPACES = /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff]/; // Thai, Lao, Burmese, Khmer, Japanese, Chinese
/** Words, also for languages written without spaces. Punctuation stays with the word before it. */
function pieces(text: string): Piece[] {
  const out: Piece[] = [];
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (!NO_SPACES.test(w) || !('Segmenter' in Intl)) { out.push({ t: w, sp: true }); continue; }
    let first = true;
    for (const { segment, isWordLike } of new Intl.Segmenter(undefined, { granularity: 'word' }).segment(w)) {
      if (!first && !isWordLike) out[out.length - 1].t += segment; else out.push({ t: segment, sp: first });
      first = false;
    }
  }
  return out;
}
const glue = (p: Piece[]) => p.reduce((a, x) => a + (a && x.sp ? ' ' : '') + x.t, '');
/** Width in Latin letters: Chinese and Japanese ones are twice as wide. */
const wide = (t: string) => { let n = 0; for (const c of t) n += /[\u3000-\u30ff\u3400-\u9fff\uff00-\uff60]/.test(c) ? 2 : 1; return n; };

/**
 * Split long Whisper segments into subtitle-sized cues: ≤ 2 lines of ≤ 42 chars and ≤ 6 s,
 * sharing the segment's time in proportion to text length.
 */
export function toCues(segs: Segment[], maxChars = 84): Segment[] {
  const cues: Segment[] = [];
  for (const s of segs) {
    const dur = s.end - s.start;
    // Keep each cue to about 6 s of speech, as well as two lines.
    const cps = wide(s.text) / Math.max(dur, 0.1);
    const limit = Math.max(20, Math.min(maxChars, Math.round(cps * 6)));
    const parts: Piece[][] = [];
    let cur: Piece[] = [];
    for (const w of pieces(s.text)) {
      if (cur.length && wide(glue([...cur, w])) > limit) { parts.push(cur); cur = [w]; } else cur.push(w);
      if (/[.!?।॥。！？]$/.test(w.t) && wide(glue(cur)) > limit / 2) { parts.push(cur); cur = []; }
    }
    if (cur.length) parts.push(cur);
    const size = parts.map((p) => wide(glue(p))), total = size.reduce((a, n) => a + n, 0) || 1;
    let t = s.start;
    parts.forEach((p, i) => {
      const d = (dur * size[i]) / total;
      cues.push({ start: t, end: t + d, text: wrap2(p) });
      t += d;
    });
  }
  return cues;
}

/** Break a cue into at most two balanced lines. */
function wrap2(p: Piece[], max = 42): string {
  const all = glue(p);
  if (wide(all) <= max || p.length < 2) return all;
  let best = 1, off = Infinity;
  for (let i = 1; i < p.length; i++) { const d = Math.abs(wide(glue(p.slice(0, i))) - wide(glue(p.slice(i)))); if (d < off) { off = d; best = i; } }
  return glue(p.slice(0, best)) + '\n' + glue(p.slice(best));
}

/** Lines that fit a width. Text that already fits keeps its own line breaks. */
export function fitLines(text: string, fits: (line: string) => boolean): string[] {
  const own = text.split('\n');
  if (own.every(fits)) return own;
  const lines: Piece[][] = [[]];
  for (const w of pieces(text)) { const l = lines[lines.length - 1]; if (l.length && !fits(glue([...l, w]))) lines.push([w]); else l.push(w); }
  return lines.map(glue);
}

const blocks = (src: string) => src.replace(/\r/g, '').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
const seconds = (x: string) => { const m = x.trim().match(/^(?:(\d+):)?(\d+):(\d+)(?:[,.](\d+))?/); return m ? +(m[1] ?? 0) * 3600 + +m[2] * 60 + +m[3] + Number(`0.${m[4] ?? 0}`) : NaN; };
function readBlock(b: string): Segment | null {
  const lines = b.split('\n'), i = lines.findIndex((l) => l.includes('-->'));
  if (i < 0) return null;
  const [a, z] = lines[i].split('-->');
  const c = { start: seconds(a), end: seconds(z), text: lines.slice(i + 1).join('\n').trim() };
  return isNaN(c.start) || isNaN(c.end) ? null : c;
}
/** Parse the editor text back: one cue per block "start --> end\ntext". */
export const parseSRT = (src: string): Segment[] => blocks(src).map(readBlock).filter((c): c is Segment => !!c?.text);
/** How many blocks can't be read as subtitles. */
export const unreadable = (src: string) => blocks(src).filter((b) => b !== 'WEBVTT' && !readBlock(b)).length;
