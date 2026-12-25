/// <reference lib="webworker" />
// Whisper speech-to-text in a worker: decode audio → 16 kHz mono → transcribe in 30 s windows.
import { pipeline, env, Tensor } from '@huggingface/transformers';
import { Input, BlobSource, ALL_FORMATS, Output, WavOutputFormat, NullTarget, Conversion } from 'mediabunny';
import { MODEL_HOST, RUNTIME_HOST } from '../config/site';
import { WHISPER, whisperDtype, type WhisperSize } from '../core/models';
import type { Backend } from '../core/device';

export type Segment = { start: number; end: number; text: string };
export type InMsg =
  | { type: 'run'; file?: File; pcm?: Float32Array; size: WhisperSize; language: string | null; backend: Backend };
export type OutMsg =
  | { type: 'phase'; phase: 'download' | 'decode' | 'transcribe' }
  | { type: 'progress'; value: number; loaded?: number; total?: number }
  | { type: 'segments'; segments: Segment[]; duration: number }
  | { type: 'done'; segments: Segment[]; duration: number; backend: Backend; ms: number; language: string | null }
  | { type: 'decode-failed' }
  | { type: 'error'; message: string };

const SR = 16000;
const post = (m: OutMsg, t?: Transferable[]) => (self as any).postMessage(m, t ?? []);

env.allowLocalModels = false;
env.remoteHost = MODEL_HOST;
const onnx = (env.backends as any).onnx;
// Runtime .wasm (~27 MB) is too big for Pages; always fetch it from RUNTIME_HOST or jsDelivr.
onnx.wasm.wasmPaths = RUNTIME_HOST || `https://cdn.jsdelivr.net/npm/onnxruntime-web@${onnx.versions?.web}/dist/`;
// Half the cores (max 4): fast enough, and keeps laptops cool and the page responsive.
if ((self as any).crossOriginIsolated) onnx.wasm.numThreads = Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2)));

let asr: any = null;
let loadedKey = '';

async function load(size: WhisperSize, backend: Backend) {
  const key = size + backend;
  if (asr && loadedKey === key) return;
  post({ type: 'phase', phase: 'download' });
  const files = new Map<string, { loaded: number; total: number }>();
  asr = await pipeline('automatic-speech-recognition', WHISPER[size].id, {
    device: backend,
    dtype: whisperDtype(backend) as any,
    progress_callback: (p: any) => {
      if (p.status !== 'progress' || !p.total) return;
      files.set(p.file, { loaded: p.loaded, total: p.total });
      let l = 0, t = 0;
      for (const f of files.values()) { l += f.loaded; t += f.total; }
      // Expected total = catalogue size, so the bar doesn't jump back when a new file starts.
      const expected = Math.max(t, WHISPER[size].mb * 1e6);
      post({ type: 'progress', value: l / expected, loaded: l, total: expected });
    },
  });
  loadedKey = key;
}

/** Decode any audio/video file to 16 kHz mono Float32 using WebCodecs (streams from disk). */
async function decode(file: File): Promise<Float32Array> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const track = await input.getPrimaryAudioTrack();
  if (!track) throw new Error('NO_AUDIO');
  const duration = await input.computeDuration();
  // Time zero is where the first track starts, the same as in the preview and the burned video. Sound may begin later.
  const start = Math.max(0, await input.getFirstTimestamp());
  const parts: { at: number; pcm: Float32Array }[] = [];
  let n = 0;
  const output = new Output({ format: new WavOutputFormat(), target: new NullTarget() });
  const conv = await Conversion.init({
    input,
    output,
    tracks: 'primary', // the default language, not simply the first one in the file
    trim: { start },
    video: { discard: true },
    audio: {
      numberOfChannels: 1,
      sampleRate: SR,
      process: (s) => {
        const buf = new Float32Array(s.numberOfFrames);
        s.copyTo(buf, { planeIndex: 0, format: 'f32-planar' });
        const at = Math.round(s.timestamp * SR);
        if (at > n + SR * 0.02) n = at; // a gap in the sound: keep later words on time (tiny rounding steps are not gaps)
        parts.push({ at: n, pcm: buf });
        n += buf.length;
        return s;
      },
    },
  } as any);
  if (!conv.isValid) throw new Error('unsupported codec');
  conv.onProgress = (p) => post({ type: 'progress', value: p });
  await conv.execute();
  input.dispose?.();
  const out = new Float32Array(n);
  for (const p of parts) out.set(p.pcm, p.at);
  if (!n && duration > 0) throw new Error('unsupported codec');
  return out;
}

const rms = (a: Float32Array) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += a[i] * a[i]; return Math.sqrt(s / (a.length / 4)); };

/** Whisper language ID (transformers.js defaults to English): one decoder step after <|startoftranscript|>. */
async function detectLanguage(win: Float32Array): Promise<string | null> {
  try {
    const cfg = asr.model.generation_config;
    const ids: Record<string, number> = cfg.lang_to_id ?? {};
    const { input_features } = await asr.processor(win);
    const sot = cfg.decoder_start_token_id ?? 50258;
    const out = await asr.model({ input_features, decoder_input_ids: new Tensor('int64', BigInt64Array.from([BigInt(sot)]), [1, 1]) });
    const logits = out.logits.data as Float32Array;
    let best: string | null = null, max = -Infinity;
    for (const [tok, id] of Object.entries(ids)) if (logits[id] > max) { max = logits[id]; best = tok; }
    return best ? best.replace(/<\|(.+)\|>/, '$1') : null;
  } catch (e) {
    console.warn('language detection failed', e);
    return null;
  }
}

/** Whisper often starts a sentence at the silence before it. Move the start to the first sound. */
function skipSilence(audio: Float32Array, start: number, end: number) {
  const step = 0.1;
  let t = start;
  while (t + step < end && rms(audio.subarray(Math.round(t * SR), Math.round((t + step) * SR))) < 0.003) t += step;
  return t + step < end ? Math.max(start, t - step) : start; // a little early reads better; all silent: leave it
}

async function transcribe(audio: Float32Array, language: string | null, onSegs: (s: Segment[]) => void) {
  const W = 30 * SR, duration = audio.length / SR, segs: Segment[] = [];
  let detected = language;
  let seek = 0, span = W;
  while (seek < audio.length - SR / 2) {
    const win = audio.subarray(seek, Math.min(seek + span, audio.length));
    const isLast = seek + span >= audio.length;
    let advance = win.length;
    if (rms(win) > 0.003) {
      if (!detected) detected = await detectLanguage(win);
      const out = await asr(win, { return_timestamps: true, task: 'transcribe', ...(detected ? { language: detected } : {}) });
      let chunks: { text: string; timestamp: [number, number | null] }[] = out.chunks ?? [{ text: out.text, timestamp: [0, win.length / SR] }];
      // Fast speech in scripts that need many tokens (Bengali, for example) can fill the model's limit of 448 in one go,
      // and the rest would be lost: listen to a shorter piece instead.
      if (chunks.length === 1 && chunks[0].timestamp[1] == null && win.length > 8 * SR && asr.tokenizer.encode(chunks[0].text).length > 400) { span = Math.ceil(win.length / 2); continue; }
      // Like OpenAI's long-form decoding: drop a cut-off last segment and restart the next window at its start.
      if (!isLast && chunks.length) {
        const last = chunks[chunks.length - 1];
        const cut = last.timestamp[1] == null || last.timestamp[1] > win.length / SR - 1;
        if (cut) { if (chunks.length > 1 && last.timestamp[0] > 5) { advance = Math.round(last.timestamp[0] * SR); chunks = chunks.slice(0, -1); } }
        // It ended early but there is still sound: a sentence crossing the edge was left out. Start the next window there.
        else if (rms(win.subarray(Math.round(last.timestamp[1]! * SR))) > 0.003) advance = Math.round(Math.max(5, last.timestamp[1]!) * SR);
      }
      const base = seek / SR;
      const fresh = chunks
        .map((c) => ({ start: base + c.timestamp[0], end: base + (c.timestamp[1] ?? win.length / SR), text: c.text.trim() }))
        .filter((c) => c.text && c.end > c.start)
        .map((c) => ({ ...c, start: skipSilence(audio, c.start, c.end) }));
      segs.push(...fresh);
      onSegs(fresh);
    }
    seek += advance; span = W;
    post({ type: 'progress', value: Math.min(1, seek / audio.length) });
  }
  return { segs, duration, language: detected };
}

self.onmessage = async (e: MessageEvent<InMsg>) => {
  const m = e.data;
  try {
    let audio = m.pcm;
    if (!audio) {
      post({ type: 'phase', phase: 'decode' });
      try { audio = await decode(m.file!); }
      catch (err: any) {
        if (/NO_AUDIO/.test(err?.message)) throw err;
        post({ type: 'decode-failed' }); // main thread retries with decodeAudioData
        return;
      }
    }
    let backend = m.backend;
    try { await load(m.size, backend); }
    catch (err) {
      if (backend !== 'webgpu') throw err;
      backend = 'wasm'; asr = null; // WebGPU failed at init: fall back to WASM.
      await load(m.size, backend);
    }
    post({ type: 'phase', phase: 'transcribe' });
    const t1 = performance.now();
    const { segs, duration, language } = await transcribe(audio, m.language, (s) => post({ type: 'segments', segments: s, duration: audio!.length / SR }));
    post({ type: 'done', segments: segs, duration, backend, ms: performance.now() - t1, language });
  } catch (err: any) {
    post({ type: 'error', message: String(err?.message ?? err) });
  }
};
