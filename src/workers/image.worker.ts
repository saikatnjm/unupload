/// <reference lib="webworker" />
// Photo compressor and converter. Decodes with the browser (HEIC falls back to libheif, a separate file loaded only when needed),
// then re-encodes: JPG and WebP with the browser's encoders, small PNGs with a reduced palette (UPNG).
export type Kind = 'jpg' | 'png' | 'webp';
export type InMsg =
  | { type: 'convert'; file: File; to: Kind }
  | { type: 'compress'; file: File; to: Kind | null; limit: number | null }; // to null: keep the format; limit in bytes
export type OutMsg =
  | { type: 'progress'; value: number }
  | { type: 'done'; blob: Blob; ext: string; width: number; height: number; from: [number, number]; kept: boolean; whitened: boolean; fell: boolean; firstFrame: boolean; thumb?: Blob }
  | { type: 'error'; message: string };

const post = (m: OutMsg) => (self as any).postMessage(m);
const MIME: Record<Kind, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/** File type from its first bytes: names and MIME types lie (HEIC often has none). */
async function sniff(f: Blob) {
  const b = new Uint8Array(await f.slice(0, 64).arrayBuffer());
  const s = (a: number, n: number) => String.fromCharCode(...b.subarray(a, a + n));
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpg';
  if (s(1, 3) === 'PNG') return 'png';
  if (s(0, 4) === 'RIFF' && s(8, 4) === 'WEBP') return 'webp';
  if (s(0, 3) === 'GIF') return 'gif';
  if (s(4, 4) === 'ftyp') return /avi[fs]/.test(s(8, 56)) ? 'avif' : 'heic';
  return 'other';
}

async function animated(f: Blob, type: string) {
  if (type === 'avif') return (await f.slice(8, 12).text()) === 'avis'; // the brand of an AVIF image sequence
  if (type === 'webp') { const b = new Uint8Array(await f.slice(12, 24).arrayBuffer()); return b[3] === 0x58 && !!(b[8] & 2); } // VP8X with the animation flag
  if (type !== 'gif' && type !== 'png') return false;
  const b = new Uint8Array(await f.arrayBuffer());
  if (type === 'png') { // walk the chunks: acTL comes before IDAT
    for (let p = 8, v = new DataView(b.buffer); p + 8 < b.length; p += 12 + v.getUint32(p)) {
      const n = String.fromCharCode(...b.subarray(p + 4, p + 8));
      if (n === 'acTL') return true;
      if (n === 'IDAT') return false;
    }
    return false;
  }
  let frames = 0;
  for (let i = 0; i + 7 < b.length && frames < 2; i++) if (b[i] === 0x21 && b[i + 1] === 0xf9 && b[i + 2] === 4 && b[i + 7] === 0) frames++;
  return frames > 1;
}

let heif: Promise<any> | null = null, broke: ((e: Error) => void) | null = null;
// The HEIC library decodes in a timer of its own, so when it crashes nobody is told. Catch that here, or the photo would wait forever.
self.addEventListener('unhandledrejection', (e) => { broke?.(new Error(String((e as PromiseRejectionEvent).reason))); });
async function decodeHeic(f: File): Promise<OffscreenCanvas> {
  heif ??= (async () => {
    const { default: url } = await import('libheif-js/libheif-wasm/libheif-bundle.mjs?url'); // LGPL: kept as its own unmodified file
    const lib = (await import(/* @vite-ignore */ url)).default();
    return new ((await lib.ready) ?? lib).HeifDecoder(); // one decoder: it frees the previous photo when the next one starts
  })();
  const decoder = await heif.catch((e) => { heif = null; throw e; });
  const bytes = new Uint8Array(await f.arrayBuffer());
  const images: any[] = decoder.decode(bytes) ?? [];
  const img = images.find((i) => i.is_primary()) ?? images[0];
  if (!img) throw new Error('BAD_IMAGE');
  const w = img.get_width(), h = img.get_height();
  // iPhone photos use the wider Display P3 colours. Tell the canvas, or they come out dull.
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 65536)).replace(/\0/g, '');
  const data = new ImageData(w, h, { colorSpace: head.includes('Display P3') ? 'display-p3' : 'srgb' });
  const drawn = await new Promise((ok, no) => { broke = no; img.display(data, ok); }).catch((e) => { heif = null; throw e; }).finally(() => { broke = null; }); // after a crash the next photo gets a fresh copy
  if (!drawn) throw new Error('BAD_IMAGE');
  for (const i of images) i.free?.();
  const c = new OffscreenCanvas(w, h);
  c.getContext('2d')!.putImageData(data, 0, 0);
  return c;
}

async function decode(f: File, type: string): Promise<ImageBitmap | OffscreenCanvas> {
  try { return await createImageBitmap(f); } // upright: phone rotation is applied
  catch { if (type !== 'heic') throw new Error('BAD_IMAGE'); }
  try { return await decodeHeic(f); }
  catch (e: any) { throw /fetch|import|network/i.test(String(e?.message)) ? e : new Error('BAD_IMAGE'); }
}

type Src = ImageBitmap | OffscreenCanvas;
function draw(src: Src, w: number, h: number, white: boolean): OffscreenCanvas {
  // Halve in steps: one big jump down looks jagged in some browsers.
  while (src.width > w * 2 && src.height > h * 2) src = paint(src, Math.ceil(src.width / 2), Math.ceil(src.height / 2), false);
  return paint(src, w, h, white);
}
function paint(src: Src, w: number, h: number, white: boolean) {
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d');
  if (!g) throw new Error('out of memory');
  if (white) { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); }
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, w, h);
  return c;
}

/** Some phones can't hold a very large canvas and quietly give back an empty one. */
function holds(w: number, h: number) {
  const g = new OffscreenCanvas(w, h).getContext('2d');
  if (!g) return false;
  g.fillRect(0, 0, 1, 1);
  return g.getImageData(0, 0, 1, 1).data[3] === 255;
}

function transparent(c: OffscreenCanvas) {
  const g = c.getContext('2d')!;
  for (let y = 0; y < c.height; y += 256) {
    const d = g.getImageData(0, y, c.width, Math.min(256, c.height - y)).data;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return true;
  }
  return false;
}

async function encode(c: OffscreenCanvas, to: Kind, quality?: number): Promise<Blob> {
  const b = await c.convertToBlob({ type: MIME[to], quality });
  if (b.type !== MIME[to]) throw new Error('CANNOT_ENCODE'); // some browsers quietly return a PNG instead
  return b;
}
async function palettePng(c: OffscreenCanvas, colours: number): Promise<Blob> {
  const { encode: upng } = await import('@cantoo/pdf-lib/upng');
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  return new Blob([upng([d.buffer as ArrayBuffer], c.width, c.height, colours)], { type: MIME.png });
}

interface Fit { blob: Blob; width: number; height: number }
/** Best-looking picture that fits in `limit`: lower the quality first, then the dimensions. */
async function fit(src: Src, to: Kind, limit: number): Promise<Fit> {
  const white = to === 'jpg', W = src.width, H = src.height;
  const low = 0.5, high = 0.92;
  let scale = 1;
  for (let round = 0; round < 12; round++) {
    const w = Math.max(1, Math.round(W * scale)), h = Math.max(1, Math.round(H * scale));
    if (round && Math.max(w, h) < 16) break;
    const c = draw(src, w, h, white);
    let size: number;
    if (to === 'png') {
      if (!round) { const b = await encode(c, 'png'); if (b.size <= limit) return { blob: b, width: w, height: h }; }
      size = Infinity;
      for (const n of round ? [256] : [256, 128, 64]) { // fewer colours only while it saves the dimensions
        const b = await palettePng(c, n);
        size = Math.min(size, b.size);
        if (b.size <= limit) {
          // Shrinking overshot: PNG size doesn't follow the area exactly, so look for a slightly larger picture that fits.
          let best: Fit = { blob: b, width: w, height: h }, lo = scale, hi = Math.min(1, scale * Math.sqrt(limit / b.size) * 1.03);
          for (let i = 0; round && i < 4 && best.blob.size < limit * 0.93; i++) {
            const mid = i ? (lo + hi) / 2 : hi * 0.95, W2 = Math.round(W * mid), H2 = Math.round(H * mid), more = await palettePng(draw(src, W2, H2, white), n);
            if (more.size <= limit) { best = { blob: more, width: W2, height: H2 }; lo = mid; } else hi = mid;
          }
          return best;
        }
        if (b.size > limit * 1.8) break; // fewer colours alone won't get there
      }
    } else {
      if (limit / (w * h) > 0.08) { // with fewer bytes per pixel top quality can't fit, so don't spend time on it
        const top = await encode(c, to, high);
        if (top.size <= limit) return { blob: top, width: w, height: h };
      }
      let best = await encode(c, to, low);
      size = best.size;
      if (size <= limit) {
        for (let lo = low, hi = high, i = 0; i < 6 && best.size < limit * 0.97; i++) {
          const q = (lo + hi) / 2, b = await encode(c, to, q);
          if (b.size <= limit) { best = b; lo = q; } else hi = q;
        }
        return { blob: best, width: w, height: h };
      }
    }
    post({ type: 'progress', value: Math.min(0.9, 0.2 + round * 0.12) });
    // Aim a little under the limit; bytes grow with the area.
    scale *= Math.min(0.97, Math.sqrt(limit / size) * 0.97);
  }
  throw new Error('TARGET_TOO_SMALL');
}

self.onmessage = async ({ data: m }: MessageEvent<InMsg>) => {
  try {
    const { file } = m, type = await sniff(file), moving = await animated(file, type);
    const kept = (w: number, h: number, thumb: Blob) => post({ type: 'done', blob: file, ext: file.name.split('.').pop()!.toLowerCase(), width: w, height: h, from: [w, h], kept: true, whitened: false, fell: false, firstFrame: false, thumb });
    if (m.type === 'compress' && moving) throw new Error('ANIMATED');
    let src = await decode(file, type);
    const from: [number, number] = [src.width, src.height], SAFE = 16_000_000; // pixels every current phone can hold
    if (from[0] * from[1] > SAFE && !holds(...from)) {
      const k = Math.sqrt(SAFE / (from[0] * from[1])), full = src;
      src = paint(full, Math.floor(from[0] * k), Math.floor(from[1] * k), false);
      if ('close' in full) full.close();
    }
    post({ type: 'progress', value: 0.2 });
    const alpha = type !== 'jpg' && type !== 'heic' && transparent(draw(src, src.width, src.height, false));
    const preview = (white = false) => { // tiny picture for the list
      const k = Math.min(1, 96 / Math.max(...from));
      return draw(src, Math.max(1, Math.round(from[0] * k)), Math.max(1, Math.round(from[1] * k)), white).convertToBlob({ type: alpha && !white ? 'image/png' : 'image/jpeg', quality: 0.8 });
    };
    let to: Kind, fell = false, res: Fit;
    if (m.type === 'convert') {
      to = m.to;
      res = { blob: await encode(draw(src, src.width, src.height, to === 'jpg'), to, 0.92), width: src.width, height: src.height };
    } else {
      const same = !m.to || m.to === type;
      if (same && m.limit && file.size <= m.limit && ['jpg', 'png', 'webp'].includes(type)) return kept(...from, await preview());
      to = m.to ?? (type === 'png' || type === 'webp' || type === 'jpg' ? type : alpha ? 'png' : 'jpg');
      const go = async (): Promise<Fit> => {
        if (m.limit) return fit(src, to, m.limit);
        const c = draw(src, src.width, src.height, to === 'jpg');
        let blob = to === 'png' ? await palettePng(c, 256) : await encode(c, to, 0.75);
        // HEIC and AVIF are tighter than JPG: go gentler steps down until the result is really smaller.
        if (to !== 'png') for (let q = 0.65; q > 0.4 && blob.size >= file.size; q -= 0.1) blob = await encode(c, to, q);
        if (to === 'png') { const l = await encode(c, 'png'); if (l.size <= blob.size) blob = l; }
        return { blob, width: c.width, height: c.height };
      };
      try { res = await go(); } catch (e: any) {
        if (e?.message !== 'CANNOT_ENCODE' || m.to) throw e;
        to = alpha ? 'png' : 'jpg'; fell = true; res = await go(); // this browser can read WebP but not write it
      }
      if (!m.limit && to === type && res.width === from[0] && res.blob.size >= file.size) return kept(...from, await preview());
    }
    const thumb = await preview(to === 'jpg');
    if ('close' in src) src.close();
    post({ type: 'done', blob: res.blob, ext: to, width: res.width, height: res.height, from, kept: false, whitened: alpha && to === 'jpg', fell, firstFrame: moving, thumb });
  } catch (e: any) {
    post({ type: 'error', message: String(e?.message ?? e) });
  }
};
