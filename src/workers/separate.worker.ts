/// <reference lib="webworker" />
// Vocal remover in a worker: decode to 44.1 kHz stereo → STFT → Spleeter 2-stem masks → two WAV files.
// Follows Deezer's reference (spleeter/model/__init__.py): 4096-point periodic Hann window, hop 1024,
// 4096 zeros in front, 512-frame blocks, the model sees bins 0–1023 (up to 11 kHz), soft masks with
// exponent 2, inverse STFT × 2/3. Above 11 kHz we use Deezer's "average" mask extension rather than
// "zeros", so the music keeps its cymbals and air instead of going dull.
import * as ort from 'onnxruntime-web/wasm';
import { Input, BlobSource, ALL_FORMATS, Output, WavOutputFormat, NullTarget, Conversion } from 'mediabunny';
import { RUNTIME_HOST } from '../config/site';
import { SPLEETER, spleeterUrl } from '../core/models';
import { FFT } from '../core/fft';

export type InMsg = { type: 'run'; file?: File; pcm?: [Float32Array, Float32Array] };
export type OutMsg =
  | { type: 'phase'; phase: 'download' | 'decode' | 'separate' }
  | { type: 'progress'; value: number; loaded?: number; total?: number }
  | { type: 'done'; vocals: Blob; music: Blob; duration: number; ms: number }
  | { type: 'decode-failed' }
  | { type: 'error'; message: string };

const SR = 44100, N = 4096, HOP = 1024, T = 512, F = 1024, BINS = N / 2 + 1, EPS = 1e-10;
const post = (m: OutMsg) => (self as any).postMessage(m);

ort.env.wasm.wasmPaths = RUNTIME_HOST || `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ort.env.versions.web}/dist/`;
// Half the cores (max 4), like the other tools: fast enough and keeps laptops cool.
ort.env.wasm.numThreads = (self as any).crossOriginIsolated ? Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2))) : 1;

let sessions: { v: ort.InferenceSession; a: ort.InferenceSession } | null = null;

/** Fetch a model file with progress, keeping it in Cache Storage for next time. */
async function getModel(url: string, onBytes: (n: number) => void): Promise<Uint8Array> {
  const cache = 'caches' in self ? await caches.open('unupload-models') : null;
  let res = await cache?.match(url);
  if (!res) {
    const net = await fetch(url);
    if (!net.ok || !net.body) throw new Error(`Failed to fetch model (${net.status})`);
    const chunks: Uint8Array[] = [];
    const reader = net.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); onBytes(value.length);
    }
    const blob = new Blob(chunks as BlobPart[]);
    await cache?.put(url, new Response(blob)).catch(() => {}); // out of quota: just don't cache
    return new Uint8Array(await blob.arrayBuffer());
  }
  const buf = new Uint8Array(await res.arrayBuffer());
  onBytes(buf.length);
  return buf;
}

async function load() {
  if (sessions) return;
  post({ type: 'phase', phase: 'download' });
  const total = SPLEETER.mb * 1e6;
  let got = 0;
  const tick = (n: number) => { got += n; post({ type: 'progress', value: Math.min(1, got / total), loaded: got, total }); };
  const [vb, ab] = await Promise.all([getModel(spleeterUrl(SPLEETER.files.vocals), tick), getModel(spleeterUrl(SPLEETER.files.accompaniment), tick)]);
  const opt: ort.InferenceSession.SessionOptions = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  sessions = { v: await ort.InferenceSession.create(vb, opt), a: await ort.InferenceSession.create(ab, opt) };
}

/** Decode any audio/video file to 44.1 kHz stereo, stored as 16-bit to halve memory. */
async function decode(file: File): Promise<[Int16Array, Int16Array]> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const track = await input.getPrimaryAudioTrack();
  if (!track) throw new Error('NO_AUDIO');
  const L: Int16Array[] = [], R: Int16Array[] = [];
  let n = 0;
  const output = new Output({ format: new WavOutputFormat(), target: new NullTarget() });
  const conv = await Conversion.init({
    input, output, tracks: 'primary', video: { discard: true },
    audio: {
      numberOfChannels: 2, sampleRate: SR,
      process: (s: any) => {
        const f = new Float32Array(s.numberOfFrames);
        for (const [c, dst] of [[0, L], [1, R]] as const) {
          s.copyTo(f, { planeIndex: c, format: 'f32-planar' });
          dst.push(toI16(f));
        }
        n += s.numberOfFrames;
        return s;
      },
    },
  } as any);
  if (!conv.isValid) throw new Error('unsupported codec');
  conv.onProgress = (p) => post({ type: 'progress', value: p });
  await conv.execute();
  input.dispose?.();
  if (!n) throw new Error('unsupported codec');
  return [join(L, n), join(R, n)];
}

const toI16 = (f: Float32Array) => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) { const x = f[i]; o[i] = x <= -1 ? -32768 : x >= 1 ? 32767 : x * 32767; } return o; };
const join = (parts: Int16Array[], n: number) => { const o = new Int16Array(n); let p = 0; for (const a of parts) { o.set(a, p); p += a.length; } return o; };

function wavHeader(frames: number): ArrayBuffer {
  const b = new DataView(new ArrayBuffer(44)), bytes = frames * 4;
  const s = (o: number, t: string) => { for (let i = 0; i < 4; i++) b.setUint8(o + i, t.charCodeAt(i)); };
  s(0, 'RIFF'); b.setUint32(4, 36 + bytes, true); s(8, 'WAVE'); s(12, 'fmt ');
  b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 2, true); b.setUint32(24, SR, true);
  b.setUint32(28, SR * 4, true); b.setUint16(32, 4, true); b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, bytes, true);
  return b.buffer;
}

/** float16 bits → float32, for models whose outputs are half precision. */
function halfToFloat(h: Uint16Array): Float32Array {
  const o = new Float32Array(h.length);
  for (let i = 0; i < h.length; i++) {
    const x = h[i], s = x & 0x8000 ? -1 : 1, e = (x >> 10) & 31, m = x & 1023;
    o[i] = e === 0 ? s * m * 2 ** -24 : e === 31 ? (m ? NaN : s * Infinity) : s * (1 + m / 1024) * 2 ** (e - 15);
  }
  return o;
}
function floatToHalf(f: Float32Array): Uint16Array {
  const o = new Uint16Array(f.length), fv = new Float32Array(1), iv = new Uint32Array(fv.buffer);
  for (let i = 0; i < f.length; i++) {
    fv[0] = f[i]; const x = iv[0], s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112, m = x & 0x7fffff;
    o[i] = e <= 0 ? s : e >= 31 ? s | 0x7c00 : s | (e << 10) | ((m + 0x1000) >>> 13);
  }
  return o;
}

async function runModel(s: ort.InferenceSession, x: Float32Array): Promise<Float32Array> {
  const half = (s as any).inputMetadata?.[0]?.type === 'float16';
  const t = half ? new ort.Tensor('float16', floatToHalf(x), [2, 1, T, F]) : new ort.Tensor('float32', x, [2, 1, T, F]);
  const out = (await s.run({ [s.inputNames[0]]: t }))[s.outputNames[0]];
  const d = out.data as any;
  return out.type === 'float16' ? (d instanceof Uint16Array ? halfToFloat(d) : Float32Array.from(d)) : d;
}

async function separate(L: Int16Array, R: Int16Array) {
  const len = L.length, fft = new FFT(N);
  const win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N); // periodic Hann
  const frames = Math.ceil((len + N) / HOP), blocks = Math.ceil(frames / T);
  // Per block: spectra of both channels (bins 0..2048), the model input, and an overlap-add buffer per stem.
  const xr = [new Float32Array(T * BINS), new Float32Array(T * BINS)], xi = [new Float32Array(T * BINS), new Float32Array(T * BINS)];
  const mag = new Float32Array(2 * T * F);
  const span = T * HOP + N, acc = [new Float32Array(span * 2), new Float32Array(span * 2)]; // [stem][interleaved L/R]
  const re = new Float32Array(N), im = new Float32Array(N);
  const masks = [[new Float32Array(BINS), new Float32Array(BINS)], [new Float32Array(BINS), new Float32Array(BINS)]]; // [stem][channel]
  const parts: BlobPart[][] = [[wavHeader(len)], [wavHeader(len)]];
  let written = 0; // output samples already flushed (original coordinates)
  const sample = (a: Int16Array, p: number) => (p >= 0 && p < len ? a[p] / 32768 : 0);

  for (let b = 0; b < blocks; b++) {
    const base = b * T * HOP - N; // original-signal position of this block's first frame (4096 zeros in front)
    // 1. STFT both channels at once: z = left + i·right, then split the two real spectra.
    for (let t = 0; t < T; t++) {
      const p0 = base + t * HOP;
      for (let i = 0; i < N; i++) { re[i] = sample(L, p0 + i) * win[i]; im[i] = sample(R, p0 + i) * win[i]; }
      fft.run(re, im);
      const o = t * BINS;
      for (let k = 0; k < BINS; k++) {
        const j = (N - k) & (N - 1);
        xr[0][o + k] = (re[k] + re[j]) / 2; xi[0][o + k] = (im[k] - im[j]) / 2;
        xr[1][o + k] = (im[k] + im[j]) / 2; xi[1][o + k] = (re[j] - re[k]) / 2;
      }
      for (let c = 0; c < 2; c++) for (let k = 0; k < F; k++) {
        const r = xr[c][o + k], q = xi[c][o + k];
        mag[c * T * F + t * F + k] = Math.sqrt(r * r + q * q);
      }
    }
    // 2. Both models estimate their source's magnitude; turn them into soft masks.
    const v = await runModel(sessions!.v, mag), a = await runModel(sessions!.a, mag);
    // 3. Mask, inverse STFT, overlap-add. Stem 0 = vocals, 1 = music.
    for (let t = 0; t < T; t++) {
      const o = t * BINS;
      for (let c = 0; c < 2; c++) {
        let sv = 0, sa = 0;
        for (let k = 0; k < F; k++) {
          const p = c * T * F + t * F + k, v2 = v[p] * v[p], a2 = a[p] * a[p], d = v2 + a2 + EPS;
          sv += masks[0][c][k] = (v2 + EPS / 2) / d;
          sa += masks[1][c][k] = (a2 + EPS / 2) / d;
        }
        masks[0][c].fill(sv / F, F); masks[1][c].fill(sa / F, F);
      }
      for (let s = 0; s < 2; s++) {
        const [mL, mR] = masks[s];
        // Rebuild z = L + i·R over the full (Hermitian) spectrum, then one inverse FFT gives both channels.
        for (let k = 0; k < BINS; k++) {
          const lr = mL[k] * xr[0][o + k], li = mL[k] * xi[0][o + k], rr = mR[k] * xr[1][o + k], ri = mR[k] * xi[1][o + k];
          re[k] = lr - ri; im[k] = li + rr;
          if (k > 0 && k < N / 2) { re[N - k] = lr + ri; im[N - k] = rr - li; }
        }
        fft.run(re, im, true);
        const out = acc[s], q0 = t * HOP;
        const g = 2 / 3 / N; // window compensation for hop = N/4, and the FFT's 1/N
        for (let i = 0; i < N; i++) { const w = win[i] * g, q = (q0 + i) * 2; out[q] += re[i] * w; out[q + 1] += im[i] * w; }
      }
    }
    // 4. The first T·HOP samples of this block are final: write them as 16-bit, keep the tail for the next block.
    const start = Math.max(0, -base), end = Math.min(T * HOP, len - base);
    for (let s = 0; s < 2; s++) {
      if (end > start) {
        const f = acc[s].subarray(start * 2, end * 2);
        parts[s].push(toI16(f).buffer as ArrayBuffer);
      }
      acc[s].copyWithin(0, T * HOP * 2); acc[s].fill(0, N * 2);
    }
    if (end > start) written += end - start;
    post({ type: 'progress', value: (b + 1) / blocks });
  }
  if (written !== len) throw new Error(`length mismatch ${written} ≠ ${len}`);
  return { vocals: new Blob(parts[0], { type: 'audio/wav' }), music: new Blob(parts[1], { type: 'audio/wav' }), duration: len / SR };
}

self.onmessage = async (e: MessageEvent<InMsg>) => {
  const m = e.data;
  try {
    let pcm: [Int16Array, Int16Array];
    if (m.pcm) pcm = [toI16(m.pcm[0]), toI16(m.pcm[1])];
    else {
      post({ type: 'phase', phase: 'decode' });
      try { pcm = await decode(m.file!); }
      catch (err: any) {
        if (/NO_AUDIO/.test(err?.message)) throw err;
        post({ type: 'decode-failed' }); // main thread retries with decodeAudioData
        return;
      }
    }
    await load();
    post({ type: 'phase', phase: 'separate' });
    const t0 = performance.now();
    const r = await separate(pcm[0], pcm[1]);
    post({ type: 'done', ...r, ms: performance.now() - t0 });
  } catch (err: any) {
    post({ type: 'error', message: String(err?.message ?? err) });
  }
};
