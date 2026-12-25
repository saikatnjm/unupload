import { type Doc, JsonError, explain, inspect, isContainer, keyOf, looksLikeLines, parse } from '../core/json-parse.ts';
import { MAX_OUTPUT, type Mode, type PathStyle, View, format, formattedLength, isString, pathOf, sortKeys, valueOf } from '../core/json-view.ts';
import { serve } from './ui.ts';

let doc: Doc, view: View;

async function read(src: string | File): Promise<{ text: string; note: string }> {
  if (typeof src === 'string') return { text: src, note: /[\ud800-\udfff]/.test(src) && !src.isWellFormed() ? 'This text has half of a character pair (a lone surrogate). Copying or saving replaces it with a question mark symbol.' : '' };
  if (src.size > 450e6) throw new Error('This file is too large. Browsers cannot hold more than about 500 MB of text at once.');
  const bytes = new Uint8Array(await src.arrayBuffer());
  const enc = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
  try { return { text: new TextDecoder(enc, { fatal: true, ignoreBOM: true }).decode(bytes), note: enc === 'utf-8' ? '' : `The file was ${enc.toUpperCase()}. Copy and Download give UTF-8.` }; }
  catch { throw new Error('This file is not UTF-8 or UTF-16 text, so it was not opened. Reading it anyway would silently change characters.'); }
}

serve({
  async load({ src, lines, sort }: { src: string | File; lines: boolean; sort: boolean }) {
    const { text, note } = await read(src);
    const t = performance.now();
    let asLines = false;
    try {
      try { doc = parse(text); }
      catch (e) {
        // The choice to read lines only matters for text that is not normal JSON.
        if (!lines || !(e instanceof JsonError) || !looksLikeLines(text, e)) throw e;
        doc = parse(text, true); asLines = true;
      }
    } catch (e) { if (e instanceof JsonError) return { ok: false, error: explain(text, e), empty: e.code === 'empty', lines: !lines && looksLikeLines(text, e) }; throw e; }
    const bom = text.charCodeAt(0) === 0xfeff;
    if (sort) doc = parse(sortKeys(doc));
    const found = inspect(doc);
    view = new View(doc, found.dup);
    const label = (id: number) => ({ id, path: pathOf(doc, id, 'jsonpath').slice(0, 120), value: isContainer(doc, id) ? '' : doc.text.slice(doc.start[id], Math.min(doc.end[id], doc.start[id] + 60)) });
    return {
      ok: true, ms: performance.now() - t, chars: text.length, values: doc.n, depth: doc.maxDepth, rows: view.size, note, bom, lines: asLines ? doc.count[0] : 0,
      big: found.big.slice(0, 50).map(label), bigTotal: found.bigTotal, dup: found.dup.slice(0, 50).map(label), dupTotal: found.dupTotal,
    };
  },
  mode(m: Mode) { view.setMode(m); return view.size; },
  rows([a, b]: [number, number]) { const out = []; for (let r = a; r < Math.min(b, view.size); r++) out.push(view.row(r)); return out; },
  toggle({ id, deep }: { id: number; deep: boolean }) { view.toggle(id, deep); return view.size; },
  expand(level: number) { view.expand(level); return view.size; },
  search({ q, matchCase }: { q: string; matchCase: boolean }) { return view.search(q, matchCase); },
  hit(k: number) { const id = view.hits[k], row = view.reveal(id); return { id, row, total: view.size }; },
  reveal(id: number) { return { id, row: view.reveal(id), total: view.size }; },
  find(id: number) { return view.rows.subarray(0, view.size).indexOf(id); },
  parent(id: number) { return doc.parent[id]; },
  path({ id, style }: { id: number; style: PathStyle }) { return pathOf(doc, id, style); },
  value({ id, indent, plain }: { id: number; indent: string; plain: boolean }) {
    const raw = valueOf(doc, id, indent);
    return plain && isString(doc, id) ? (JSON.parse(raw) as string) : raw;
  },
  keyText(id: number) { return doc.keyEnd[id] ? keyOf(doc, id) : ''; },
  output({ indent, blob }: { indent: string; blob: boolean }) {
    const len = formattedLength(doc, indent.length);
    if (indent && len > MAX_OUTPUT) throw new Error(`Indenting this would make ${Math.round(len / 1e9).toLocaleString('en-US')} GB of text because it is nested ${doc.maxDepth.toLocaleString('en-US')} levels deep. Use Minified instead.`);
    const parts = [...format(doc, indent)];
    return blob ? new Blob(parts, { type: 'application/json' }) : parts.join('');
  },
  head(n: number) { let s = '', cut = false; for (const p of format(doc, '')) { s += p; if (s.length > n) { cut = true; break; } } return { text: s.slice(0, n), cut }; },
});
