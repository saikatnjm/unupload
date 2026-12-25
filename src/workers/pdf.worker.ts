/// <reference lib="webworker" />
// Merge PDFs, and make PDFs smaller by recompressing the pictures inside them. Text, fonts and vector drawings are never turned into pictures.
import { PDFDocument, PDFPage, PDFDict, PDFArray, PDFName, PDFNumber, PDFRef, PDFStream, PDFRawStream, PDFString, PDFHexString, PDFObject, PDFObjectCopier, PDFPageLeaf, decodePDFRawStream, type PDFContext } from '@cantoo/pdf-lib';
import { crc32 } from '../core/zip';

export type InMsg = { type: 'merge'; files: File[] } | { type: 'compress'; file: File; level: number; limit: number | null };
export type OutMsg =
  | { type: 'progress'; value: number }
  | { type: 'done'; blob: Blob; pages: number; kept: boolean; missed: boolean; pictures: number; signed: boolean }
  | { type: 'error'; message: string; file?: string };

const post = (m: OutMsg) => (self as any).postMessage(m);
const N = (s: string) => PDFName.of(s);

async function load(f: File): Promise<PDFDocument> {
  const bytes = new Uint8Array(await f.arrayBuffer());
  if (!new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF')) throw new Error('PDF_BROKEN');
  let doc: PDFDocument;
  try { doc = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true }); }
  catch (e: any) { throw /memory|allocation|array length/i.test(String(e?.message)) ? e : new Error('PDF_BROKEN'); }
  if (doc.isEncrypted) throw new Error('PDF_LOCKED');
  let pages = 0;
  try { pages = doc.getPageCount(); doc.getPages(); } catch {}
  if (!pages) throw new Error('PDF_BROKEN');
  return doc;
}

const get = <T>(ctx: PDFContext, o: PDFObject | undefined, type: Function & { prototype: T }): T | undefined => {
  const v = ctx.lookup(o as any);
  return (v as any) instanceof type ? (v as unknown as T) : undefined;
};
const isSigned = (d: PDFDocument) => {
  const form = get(d.context, d.catalog.get(N('AcroForm')), PDFDict);
  return !!((form && get(d.context, form.get(N('SigFlags')), PDFNumber)?.asNumber()) ?? 0);
};

/** Drop objects nothing points to any more (old versions of edited pages, replaced pictures). */
function sweep(ctx: PDFContext) {
  const seen = new Set<PDFRef>(), todo: (PDFObject | undefined)[] = [ctx.trailerInfo.Root, ctx.trailerInfo.Info, ctx.trailerInfo.ID] as any;
  while (todo.length) {
    const o = todo.pop();
    if (o instanceof PDFRef) { if (!seen.has(o)) { seen.add(o); todo.push(ctx.lookup(o)); } }
    else if (o instanceof PDFDict) for (const [, v] of o.entries()) todo.push(v);
    else if (o instanceof PDFArray) for (let i = 0; i < o.size(); i++) todo.push(o.get(i));
    else if (o instanceof PDFStream) todo.push(o.dict);
  }
  for (const [ref] of ctx.enumerateIndirectObjects()) if (!seen.has(ref)) ctx.delete(ref);
}

/** Store identical pictures, fonts and colour profiles once. Merged files often share a logo and the same fonts. */
function dedupe(ctx: PDFContext) {
  const shareable = (d: PDFDict) => ctx.lookup(d.get(N('Subtype'))) === N('Image') || ['Length1', 'Length2', 'N'].some((k) => d.has(N(k))) || /Type1C|CIDFontType0C|OpenType/.test(String(d.get(N('Subtype')) ?? ''));
  for (let pass = 0; pass < 3; pass++) { // again: pictures become identical once their masks are shared
    const first = new Map<string, [PDFRef, Uint8Array]>(), swap = new Map<PDFRef, PDFRef>();
    for (const [ref, o] of ctx.enumerateIndirectObjects()) {
      if (!(o instanceof PDFRawStream) || !shareable(o.dict)) continue;
      const b = o.contents, key = `${b.length}:${crc32(b)}:${o.dict}`, seen = first.get(key);
      if (!seen) first.set(key, [ref, b]);
      else if (seen[1].every((v, i) => v === b[i])) swap.set(ref, seen[0]);
    }
    if (!swap.size) return;
    const fix = (o: PDFObject) => {
      if (o instanceof PDFStream) fix(o.dict);
      else if (o instanceof PDFDict) for (const [k, v] of o.entries()) { const t = v instanceof PDFRef && swap.get(v); if (t) o.set(k, t); else if (!(v instanceof PDFRef)) fix(v); }
      else if (o instanceof PDFArray) for (let i = 0; i < o.size(); i++) { const v = o.get(i), t = v instanceof PDFRef && swap.get(v); if (t) o.set(i, t); else if (!(v instanceof PDFRef)) fix(v); }
    };
    for (const [ref, o] of ctx.enumerateIndirectObjects()) if (swap.has(ref)) ctx.delete(ref); else fix(o);
  }
}

const save = async (d: PDFDocument) => new Blob([(await d.save({ rewrite: true, updateFieldAppearances: false, addDefaultPage: false })) as BlobPart], { type: 'application/pdf' });

// ---------- Merge ----------

/** Links and bookmarks may point to a place by name. Names clash between files, so point them at the page itself. */
function resolveNames(doc: PDFDocument) {
  const ctx = doc.context, names = new Map<string, PDFObject>();
  const text = (o?: PDFObject) => (o instanceof PDFString || o instanceof PDFHexString ? o.decodeText() : o instanceof PDFName ? o.decodeText() : null);
  const old = get(ctx, doc.catalog.get(N('Dests')), PDFDict);
  if (old) for (const [k, v] of old.entries()) names.set(k.decodeText(), v);
  const tree = get(ctx, doc.catalog.get(N('Names')), PDFDict), seen = new Set<PDFObject>();
  const todo: PDFObject[] = [tree?.get(N('Dests'))].filter(Boolean) as PDFObject[];
  while (todo.length) {
    const node = get(ctx, todo.pop(), PDFDict);
    if (!node || seen.has(node)) continue;
    seen.add(node);
    const list = get(ctx, node.get(N('Names')), PDFArray), kids = get(ctx, node.get(N('Kids')), PDFArray);
    if (list) for (let i = 0; i + 1 < list.size(); i += 2) { const k = text(ctx.lookup(list.get(i))); if (k != null) names.set(k, list.get(i + 1)); }
    if (kids) for (let i = 0; i < kids.size(); i++) todo.push(kids.get(i));
  }
  if (!names.size) return;
  const real = (o?: PDFObject) => {
    const k = text(ctx.lookup(o as any) as any);
    if (k == null) return null;
    const v = ctx.lookup(names.get(k) as any);
    return v instanceof PDFDict ? (get(ctx, v.get(N('D')), PDFArray) ?? null) : v instanceof PDFArray ? v : null;
  };
  for (const [, o] of ctx.enumerateIndirectObjects()) {
    const fix = (d: PDFDict) => {
      const dest = real(d.get(N('Dest'))); if (dest) d.set(N('Dest'), dest);
      const a = get(ctx, d.get(N('A')), PDFDict) ?? d;
      if (a.get(N('S')) === N('GoTo')) { const t = real(a.get(N('D'))); if (t) a.set(N('D'), t); }
    };
    if (o instanceof PDFDict) {
      fix(o);
      const annots = get(ctx, o.get(N('Annots')), PDFArray);
      if (annots) for (let i = 0; i < annots.size(); i++) { const d = annots.get(i); if (d instanceof PDFDict) fix(d); }
    }
  }
}

/** Copies objects between PDFs with a work list. The library's own way calls itself for every link, and runs out of stack on long documents. */
function copier(src: PDFContext, dst: PDFContext) {
  const c = PDFObjectCopier.for(src, dst) as any, seen = new Map<PDFRef, PDFRef>(), todo: PDFRef[] = [];
  c.copyPDFIndirectObject = (ref: PDFRef) => {
    let to = seen.get(ref);
    if (!to) { seen.set(ref, (to = dst.nextRef())); todo.push(ref); }
    return to;
  };
  return <T extends PDFObject>(o: T): T => {
    const made = c.copy(o);
    while (todo.length) { const ref = todo.pop()!, v = src.lookup(ref); if (v) dst.assign(seen.get(ref)!, c.copy(v)); }
    return made;
  };
}

/** "All layers off unless listed" becomes a plain list of hidden layers, so files with different defaults can be joined. */
function listHidden(ctx: PDFContext, oc: PDFDict) {
  const d = get(ctx, oc.get(N('D')), PDFDict), all = get(ctx, oc.get(N('OCGs')), PDFArray);
  if (!d || !all || ctx.lookup(d.get(N('BaseState'))) !== N('OFF')) return;
  const on = new Set(get(ctx, d.get(N('ON')), PDFArray)?.asArray());
  d.set(N('OFF'), ctx.obj(all.asArray().filter((r) => !on.has(r))));
  d.delete(N('BaseState'));
}

async function merge(files: File[]) {
  const out = await PDFDocument.create({ updateMetadata: false }), dst = out.context;
  const root = dst.nextRef(), items: { ref: PDFRef; dict: PDFDict }[] = [];
  const fields = dst.obj([]) as PDFArray, forms: PDFDict[] = [], layers: PDFDict[] = [], used = new Set<string>();
  let signed = false;
  for (const [n, f] of files.entries()) {
    try {
      const doc = await load(f), src = doc.context;
      signed ||= isSigned(doc);
      resolveNames(doc);
      // One copier per file, and pages copied by reference, so links between pages keep pointing at the right copy.
      const copy = copier(src, dst);
      const refs = doc.getPages().map((p) => p.ref);
      let first: PDFRef | null = null;
      for (const r of refs) {
        const ref = copy(r), leaf = dst.lookup(ref);
        if (!(leaf instanceof PDFPageLeaf)) throw new Error('PDF_BROKEN');
        first ??= ref;
        out.addPage(PDFPage.of(leaf, ref, out));
      }
      // Bookmarks: each file becomes one top-level entry with its own bookmarks inside.
      let dict = dst.obj({}) as PDFDict, ref = dst.nextRef();
      const outlines = doc.catalog.get(N('Outlines'));
      if (outlines instanceof PDFRef && get(src, outlines, PDFDict)?.has(N('First'))) {
        const r = copy(outlines), d = dst.lookup(r); if (d instanceof PDFDict) { ref = r; dict = d; dict.delete(N('Type')); }
      }
      dict.set(N('Title'), PDFHexString.fromText(f.name.replace(/\.pdf$/i, '')));
      dict.set(N('Parent'), root);
      dict.set(N('Dest'), dst.obj([first!, N('Fit')]));
      const count = get(dst, dict.get(N('Count')), PDFNumber)?.asNumber();
      if (count) dict.set(N('Count'), PDFNumber.of(-Math.abs(count))); // closed by default
      dst.assign(ref, dict);
      items.push({ ref, dict });
      // Form fields stay fillable. A name used in two files would link the fields, so later ones are renamed.
      const form = get(src, doc.catalog.get(N('AcroForm')), PDFDict);
      const list = form && get(src, form.get(N('Fields')), PDFArray);
      if (form && list?.size()) {
        for (let i = 0; i < list.size(); i++) {
          const o = list.get(i);
          if (!(o instanceof PDFRef) || !get(src, o, PDFDict)) continue;
          const r = copy(o), field = get(dst, r, PDFDict)!, t = dst.lookup(field.get(N('T')) as any);
          const name = t instanceof PDFString || t instanceof PDFHexString ? t.decodeText() : '';
          if (name && used.has(name)) field.set(N('T'), PDFHexString.fromText(`${name}_${n + 1}`)); else used.add(name);
          fields.push(r);
        }
        const kept = dst.obj({}) as PDFDict;
        for (const k of ['DR', 'DA', 'NeedAppearances']) { const v = form.get(N(k)); if (v) kept.set(N(k), copy(v)); }
        forms.push(kept);
      }
      const oc = doc.catalog.get(N('OCProperties'));
      if (oc) { const d = get(dst, copy(oc), PDFDict); if (d) { listHidden(dst, d); layers.push(d); } }
    } catch (e: any) { throw Object.assign(new Error(String(e?.message ?? e)), { file: f.name }); }
    post({ type: 'progress', value: ((n + 1) / files.length) * 0.9 });
  }
  items.forEach(({ dict }, i) => {
    dict.delete(N('Prev')); dict.delete(N('Next'));
    if (i) dict.set(N('Prev'), items[i - 1].ref);
    if (i < items.length - 1) dict.set(N('Next'), items[i + 1].ref);
  });
  dst.assign(root, dst.obj({ Type: 'Outlines', First: items[0].ref, Last: items[items.length - 1].ref, Count: items.length }));
  out.catalog.set(N('Outlines'), root);
  if (forms.length) {
    const form = forms[0];
    form.set(N('Fields'), fields);
    // Fonts the later files' fields use.
    const fonts = (d: PDFDict) => get(dst, get(dst, d.get(N('DR')), PDFDict)?.get(N('Font')), PDFDict);
    for (const f of forms.slice(1)) {
      if (f.has(N('NeedAppearances'))) form.set(N('NeedAppearances'), f.get(N('NeedAppearances'))!);
      if (!form.has(N('DR'))) { const dr = f.get(N('DR')); if (dr) form.set(N('DR'), dr); continue; }
      const a = fonts(form), b = fonts(f);
      if (a && b) for (const [k, v] of b.entries()) if (!a.has(k)) a.set(k, v);
    }
    out.catalog.set(N('AcroForm'), dst.register(form));
  }
  if (layers.length) { // hidden layers must stay hidden
    const to = layers[0], join = (a: PDFDict | undefined, b: PDFDict | undefined, k: string) => {
      if (!a || !b) return;
      const x = get(dst, a.get(N(k)), PDFArray), y = get(dst, b.get(N(k)), PDFArray);
      if (y) { if (x) for (let i = 0; i < y.size(); i++) x.push(y.get(i)); else a.set(N(k), y); }
    };
    for (const l of layers.slice(1)) {
      join(to, l, 'OCGs');
      for (const k of ['ON', 'OFF', 'Order', 'AS', 'RBGroups', 'Locked']) join(get(dst, to.get(N('D')), PDFDict), get(dst, l.get(N('D')), PDFDict), k);
    }
    out.catalog.set(N('OCProperties'), dst.register(to));
  }
  sweep(dst); dedupe(dst);
  const pages = out.getPageCount(), blob = await save(out);
  post({ type: 'done', blob, pages, kept: false, missed: false, pictures: 0, signed });
}

// ---------- Compress ----------

const pump = async (d: Uint8Array, s: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([d as BlobPart]).stream().pipeThrough(s as any)).arrayBuffer());

function filters(ctx: PDFContext, d: PDFDict): string[] {
  const f = ctx.lookup(d.get(N('Filter')));
  if (f instanceof PDFName) return [f.decodeText()];
  if (f instanceof PDFArray) return Array.from({ length: f.size() }, (_, i) => (ctx.lookup(f.get(i)) as PDFName).decodeText());
  return [];
}

/** Undo PNG and TIFF row prediction. */
function unpredict(d: Uint8Array, predictor: number, colors: number, columns: number) {
  if (predictor < 2) return d;
  const row = columns * colors, rows = Math.floor(d.length / (predictor === 2 ? row : row + 1));
  if (predictor === 2) { for (let y = 0; y < rows; y++) for (let i = colors; i < row; i++) d[y * row + i] += d[y * row + i - colors]; return d; }
  const o = new Uint8Array(row * rows);
  for (let y = 0; y < rows; y++) {
    const t = d[y * (row + 1)], s = y * (row + 1) + 1, p = y * row;
    for (let i = 0; i < row; i++) {
      const a = i >= colors ? o[p + i - colors] : 0, b = y ? o[p + i - row] : 0, c = y && i >= colors ? o[p + i - row - colors] : 0;
      let v = 0;
      if (t === 1) v = a; else if (t === 2) v = b; else if (t === 3) v = (a + b) >> 1;
      else if (t === 4) { const q = a + b - c, x = Math.abs(q - a), z = Math.abs(q - b), w = Math.abs(q - c); v = x <= z && x <= w ? a : z <= w ? b : c; }
      o[p + i] = d[s + i] + v;
    }
  }
  return o;
}

/** Colour channels of a colour space this tool understands, or 0. */
function channels(ctx: PDFContext, o: PDFObject | undefined): number {
  const c = ctx.lookup(o as any) as any, name = c instanceof PDFName ? c.decodeText() : c instanceof PDFArray ? (ctx.lookup(c.get(0)) as PDFName)?.decodeText?.() : '';
  if (name === 'DeviceRGB' || name === 'CalRGB') return 3;
  if (name === 'DeviceGray') return 1;
  if (name !== 'ICCBased') return 0;
  const s = get(ctx, c.get(1), PDFStream), n = get(ctx, s?.dict.get(N('N')), PDFNumber)?.asNumber();
  return n === 3 || (n === 1 && s instanceof PDFRawStream && usualGrey(s)) ? n : 0;
}

/** Results are written as RGB, so a grey profile must have about the same brightness curve, or the picture gets lighter or darker. */
function usualGrey(s: PDFRawStream) {
  try {
    const b = decodePDFRawStream(s).decode(), v = new DataView(b.buffer, b.byteOffset, b.byteLength), tags = v.getUint32(128);
    for (let i = 0, t = 132; i < tags; i++, t += 12) {
      if (v.getUint32(t) !== 0x6b545243) continue; // kTRC
      const at = v.getUint32(t + 4), kind = v.getUint32(at), n = v.getUint32(at + 8), s16 = (k: number) => v.getInt32(at + 12 + k * 4) / 65536;
      const curve = (x: number) => {
        if (kind === 0x63757276) { // curv
          if (n < 2) return n ? x ** (v.getUint16(at + 12) / 256) : x;
          const p = x * (n - 1), j = Math.min(n - 2, Math.floor(p)), y = (k: number) => v.getUint16(at + 12 + k * 2) / 65535;
          return y(j) + (y(j + 1) - y(j)) * (p - j);
        }
        const type = v.getUint16(at + 8); // para
        if (type === 0) return x ** s16(0);
        if (type === 3) return x >= s16(4) ? (s16(1) * x + s16(2)) ** s16(0) : s16(3) * x;
        return NaN;
      };
      return [0.25, 0.5, 0.75].every((x) => Math.abs(1.055 * curve(x) ** (1 / 2.4) - 0.055 - x) < 0.02);
    }
  } catch { /* unreadable profile: leave the picture alone */ }
  return false;
}

interface Pic { ref: PDFRef; dict: PDFDict; size: number; w: number; h: number; mask: boolean; open(): Promise<ImageBitmap> }

/** A JPEG without its rotation tag and colour profile. PDF readers ignore both, but browsers would apply them. */
function untag(b: Uint8Array) {
  const parts = [b.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff && b[i + 1] !== 0xda) {
    if (b[i + 1] === 0xff) { i++; continue; } // padding
    const end = i + 2 + ((b[i + 2] << 8) | b[i + 3]);
    if (b[i + 1] !== 0xe1 && b[i + 1] !== 0xe2) parts.push(b.subarray(i, end));
    i = end;
  }
  parts.push(b.subarray(i));
  // One block: Firefox can't open a JPEG whose first piece is only a few bytes long.
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

const PLAIN = ['FlateDecode', 'LZWDecode', 'ASCII85Decode', 'ASCIIHexDecode', 'RunLengthDecode'];
/** Describe a picture this tool can safely recompress, or null to leave it alone (CMYK, black-and-white scans, colour-keyed…). */
function picture(ctx: PDFContext, ref: PDFRef, s: PDFRawStream, masks: Set<PDFRef>): Pic | null {
  const d = s.dict, num = (k: string, dd = d) => get(ctx, dd.get(N(k)), PDFNumber)?.asNumber();
  if (ctx.lookup(d.get(N('Subtype'))) !== N('Image') || s.contents.length < 3000) return null;
  const w = num('Width') ?? 0, h = num('Height') ?? 0, mask = masks.has(ref);
  // Scanners often write out the default settings: "not a mask" and an unchanged value range.
  const range = ctx.lookup(d.get(N('Decode'))), plain = !range || (range instanceof PDFArray && String(range).replace(/[^\d.]+/g, ' ').trim().split(' ').every((v, i) => Number(v) === i % 2));
  if (!w || !h || String(ctx.lookup(d.get(N('ImageMask'))) ?? 'false') !== 'false' || !plain || d.has(N('Matte')) || get(ctx, d.get(N('SMask')), PDFStream)?.dict.has(N('Matte')) || ctx.lookup(d.get(N('Mask'))) instanceof PDFArray) return null;
  const fs = filters(ctx, d), last = fs[fs.length - 1], params = (() => { const p = ctx.lookup(d.get(N('DecodeParms'))); return p instanceof PDFArray ? ctx.lookup(p.get(p.size() - 1)) : p; })();
  if ((last === 'DCTDecode' ? fs.slice(0, -1) : fs).some((f) => !PLAIN.includes(f))) return null;
  // Colour space: grey, RGB, or a palette of those.
  const cs = ctx.lookup(d.get(N('ColorSpace'))) as any;
  let n = channels(ctx, cs), lut: Uint8Array | null = null, lutStream: PDFRawStream | null = null;
  if (!n && last !== 'DCTDecode' && cs instanceof PDFArray && ctx.lookup(cs.get(0)) === N('Indexed') && channels(ctx, cs.get(1)) === 3) {
    const t = ctx.lookup(cs.get(3));
    if (t instanceof PDFString || t instanceof PDFHexString) lut = t.asBytes(); else if (t instanceof PDFRawStream) lutStream = t; else return null;
    n = 1;
  }
  if (!n || (lut || lutStream ? !!range : false)) return null; // palettes count their range differently
  const base = { ref, dict: d, size: s.contents.length, w, h, mask };
  /** Undo the first `count` filters. */
  const unpack = async (st: PDFRawStream, count: number) => {
    const names = filters(ctx, st.dict).slice(0, count);
    if (names.some((f) => f !== 'FlateDecode')) {
      const dd = st.dict.clone(ctx), p = ctx.lookup(dd.get(N('DecodeParms')));
      dd.set(N('Filter'), ctx.obj(names.map((f) => N(f))));
      dd.set(N('DecodeParms'), ctx.obj(names.map((_, i) => (p instanceof PDFArray ? get(ctx, p.get(i), PDFDict) : p instanceof PDFDict ? p : undefined) ?? ctx.obj({}))));
      return decodePDFRawStream(PDFRawStream.of(dd, st.contents)).decode();
    }
    let b = st.contents; for (const _ of names) b = await pump(b, new DecompressionStream('deflate'));
    return b;
  };
  if (last === 'DCTDecode') {
    if (mask || (params instanceof PDFDict && num('ColorTransform', params) === 0)) return null;
    return { ...base, open: async () => createImageBitmap(new Blob([untag(await unpack(s, fs.length - 1))], { type: 'image/jpeg' }), { colorSpaceConversion: 'none' }) };
  }
  if (num('BitsPerComponent') !== 8 || w * h < 10000) return null;
  return {
    ...base, open: async () => {
      const p = params instanceof PDFDict ? params : undefined;
      if (p && ((num('Predictor', p) ?? 1) > 1 && ((num('Colors', p) ?? 1) !== n || (num('BitsPerComponent', p) ?? 8) !== 8 || num('Columns', p) !== w))) throw new Error('odd predictor');
      const px = unpredict(await unpack(s, fs.length), p ? num('Predictor', p) ?? 1 : 1, n, w);
      if (px.length < w * h * n) throw new Error('short picture');
      const pal = lutStream ? await unpack(lutStream, 9) : lut;
      const im = new ImageData(w, h), o = im.data;
      for (let i = 0, j = 0; j < o.length; i += n, j += 4) {
        if (pal) { const q = px[i] * 3; o[j] = pal[q]; o[j + 1] = pal[q + 1]; o[j + 2] = pal[q + 2]; }
        else if (n === 1) o[j] = o[j + 1] = o[j + 2] = px[i];
        else { o[j] = px[i]; o[j + 1] = px[i + 1]; o[j + 2] = px[i + 2]; }
        o[j + 3] = 255;
      }
      return createImageBitmap(im); // not a canvas: phones limit how large those can be
    },
  };
}

// Longest side in pixels and JPG quality, from gentle to strong. 1,750 px is about 150 dpi on an A4 page.
export const LEVELS: [number, number][] = [[3000, 0.85], [2400, 0.8], [2000, 0.75], [1750, 0.7], [1500, 0.65], [1300, 0.6], [1100, 0.55], [950, 0.5], [800, 0.45], [650, 0.4], [500, 0.35], [380, 0.3]];

type Src = ImageBitmap | OffscreenCanvas;
type Small = { bytes: Uint8Array; w: number; h: number };
async function shrink(p: Pic, [side, q]: [number, number]): Promise<Small | null> {
  let src: ImageBitmap;
  try { src = await p.open(); } catch { return null; } // can't read it: leave it exactly as it was
  const k = Math.min(1, side / Math.max(src.width, src.height)), w = Math.max(1, Math.round(src.width * k)), h = Math.max(1, Math.round(src.height * k));
  let cur: Src = src;
  const step = (sw: number, sh: number) => { const c = new OffscreenCanvas(sw, sh), g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, sw, sh); cur = c; };
  while (cur.width > w * 2 && cur.height > h * 2 && cur.width * cur.height < 64e6) step(Math.ceil(cur.width / 2), Math.ceil(cur.height / 2));
  step(w, h);
  src.close();
  const c = cur as Src as OffscreenCanvas;
  let bytes: Uint8Array;
  if (p.mask) { // transparency must stay a plain grey picture
    const d = c.getContext('2d')!.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h);
    for (let i = 0; i < g.length; i++) g[i] = d[i * 4];
    bytes = await pump(g, new CompressionStream('deflate'));
  } else bytes = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: q })).arrayBuffer());
  return bytes.length < p.size * 0.95 ? { bytes, w, h } : null;
}

/** Colour channels in a JPEG (4 = CMYK). */
function jpegChannels(b: Uint8Array) {
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return b[i + 9];
    if (m === 0xff || m === 0 || (m >= 0xd0 && m <= 0xd9)) { i += m === 0xff ? 1 : 2; continue; }
    i += 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return 0;
}

async function compress(file: File, level: number, limit: number | null) {
  const done = (blob: Blob, pages: number, o: Partial<Extract<OutMsg, { type: 'done' }>> = {}) => post({ type: 'done', blob, pages, kept: false, missed: false, pictures: 0, signed: false, ...o });
  const doc = await load(file), ctx = doc.context, pages = doc.getPageCount(), signed = isSigned(doc);
  if (limit && file.size <= limit) return done(file, pages, { kept: true });
  // Lossless part first: private editor data, page thumbnails, uncompressed streams, objects nothing uses.
  for (const p of doc.getPages()) { p.node.delete(N('PieceInfo')); p.node.delete(N('Thumb')); }
  doc.catalog.delete(N('PieceInfo'));
  const masks = new Set<PDFRef>(), streams: [PDFRef, PDFRawStream][] = [];
  sweep(ctx); dedupe(ctx);
  for (const [ref, o] of ctx.enumerateIndirectObjects()) if (o instanceof PDFRawStream) {
    streams.push([ref, o]);
    const m = o.dict.get(N('SMask')); if (m instanceof PDFRef) masks.add(m);
  }
  const pics: Pic[] = [];
  for (const [ref, o] of streams) {
    const type = ctx.lookup(o.dict.get(N('Type')));
    if (!o.dict.has(N('Filter')) && o.contents.length > 200 && type !== N('Metadata') && !o.dict.has(N('F'))) {
      const z = await pump(o.contents, new CompressionStream('deflate'));
      if (z.length < o.contents.length) { const d = o.dict.clone(ctx); d.set(N('Filter'), N('FlateDecode')); d.delete(N('DecodeParms')); ctx.assign(ref, PDFRawStream.of(d, z)); }
    }
    const p = picture(ctx, ref, ctx.lookup(ref) as PDFRawStream, masks);
    // CMYK pictures are left alone: their colours would change.
    if (p && !(filters(ctx, o.dict).join() === 'DCTDecode' && jpegChannels(o.contents) === 4)) pics.push(p);
  }
  let best = await save(doc);
  post({ type: 'progress', value: 0.1 });
  const finish = (b: Blob, pictures: number) => {
    const missed = !!limit && b.size > limit;
    if (b.size >= file.size) return done(file, pages, { kept: true, missed });
    done(b, pages, { missed, pictures, signed });
  };
  if (!pics.length || (limit && best.size <= limit)) return finish(best, 0);

  const plain = best.size, passes = limit ? 4 : 1; // passes: a binary search over 12 levels
  let pass = 0;
  const attempt = async (l: number) => {
    const made: (Small | null)[] = [];
    let size = plain;
    for (const [i, p] of pics.entries()) {
      const s = await shrink(p, LEVELS[l]);
      made.push(s); if (s) size -= p.size - s.bytes.length;
      post({ type: 'progress', value: 0.1 + 0.85 * Math.min(1, (pass + (i + 1) / pics.length) / passes) });
    }
    pass++;
    return { l, made, size };
  };
  let pick: Awaited<ReturnType<typeof attempt>>;
  if (!limit) pick = await attempt(level);
  else {
    // The gentlest level that fits. 500 bytes of slack for the changed picture headers.
    let lo = 0, hi = LEVELS.length - 1, hit: typeof pick | null = null, last: typeof pick | null = null;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1; last = await attempt(mid);
      if (last.size <= limit - 500) { hit = last; hi = mid - 1; } else lo = mid + 1;
    }
    pick = hit ?? last!;
  }
  let pictures = 0;
  pick.made.forEach((s, i) => {
    if (!s) return;
    pictures++;
    const { ref, dict, mask } = pics[i], d = dict.clone(ctx);
    d.set(N('Width'), PDFNumber.of(s.w)); d.set(N('Height'), PDFNumber.of(s.h)); d.set(N('BitsPerComponent'), PDFNumber.of(8));
    d.set(N('Filter'), N(mask ? 'FlateDecode' : 'DCTDecode')); for (const k of ['DecodeParms', 'Alternates', 'Decode']) d.delete(N(k));
    // The JPG always has three channels. Keep an RGB colour space (for a palette, the one its colours are in); grey becomes plain RGB.
    if (!mask) {
      const cs = ctx.lookup(d.get(N('ColorSpace'))) as any;
      const base = cs instanceof PDFArray && ctx.lookup(cs.get(0)) === N('Indexed') ? cs.get(1) : d.get(N('ColorSpace'));
      d.set(N('ColorSpace'), base && channels(ctx, base) === 3 ? base : N('DeviceRGB'));
    }
    ctx.assign(ref, PDFRawStream.of(d, s.bytes));
  });
  if (pictures) { sweep(ctx); const b = await save(doc); if (b.size < best.size) best = b; }
  finish(best, pictures);
}

self.onmessage = async ({ data: m }: MessageEvent<InMsg>) => {
  try { await (m.type === 'merge' ? merge(m.files) : compress(m.file, m.level, m.limit)); }
  catch (e: any) { post({ type: 'error', message: String(e?.message ?? e), file: e?.file }); }
};
