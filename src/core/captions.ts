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

/**
 * Split long Whisper segments into subtitle-sized cues: ≤ 2 lines of ≤ 42 chars and ≤ 6 s,
 * sharing the segment's time in proportion to text length.
 */
export function toCues(segs: Segment[], maxChars = 84): Segment[] {
  const cues: Segment[] = [];
  for (const s of segs) {
    const words = s.text.split(/\s+/).filter(Boolean);
    const dur = s.end - s.start;
    // Keep each cue to about 6 s of speech, as well as two lines.
    const cps = s.text.length / Math.max(dur, 0.1);
    const limit = Math.max(20, Math.min(maxChars, Math.round(cps * 6)));
    const parts: string[] = [];
    let cur = '';
    for (const w of words) {
      const next = cur ? cur + ' ' + w : w;
      if (next.length > limit && cur) { parts.push(cur); cur = w; } else cur = next;
      if (/[.!?]$/.test(w) && cur.length > limit / 2) { parts.push(cur); cur = ''; }
    }
    if (cur) parts.push(cur);
    const total = parts.reduce((a, p) => a + p.length, 0) || 1;
    let t = s.start;
    for (const p of parts) {
      const d = (dur * p.length) / total;
      cues.push({ start: t, end: t + d, text: wrap2(p) });
      t += d;
    }
  }
  return cues;
}

/** Break a cue into at most two balanced lines. */
function wrap2(t: string, max = 42): string {
  if (t.length <= max) return t;
  const mid = t.length / 2;
  let best = -1;
  for (let i = 0; i < t.length; i++) if (t[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  return best < 0 ? t : t.slice(0, best) + '\n' + t.slice(best + 1);
}

/** Parse the editor text back: one cue per block "start --> end\ntext". */
export function parseSRT(src: string): Segment[] {
  const toS = (x: string) => { const m = x.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000 : NaN; };
  return src.replace(/\r/g, '').split(/\n{2,}/).map((b) => {
    const lines = b.trim().split('\n');
    const i = lines.findIndex((l) => l.includes('-->'));
    if (i < 0) return null;
    const [a, z] = lines[i].split('-->');
    return { start: toS(a), end: toS(z), text: lines.slice(i + 1).join('\n').trim() };
  }).filter((c): c is Segment => !!c && !isNaN(c.start) && !isNaN(c.end) && !!c.text);
}
