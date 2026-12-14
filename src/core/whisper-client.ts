// Main-thread side of the Whisper worker: start, cancel, and fall back to decodeAudioData.
import type { InMsg, OutMsg, Segment } from '../workers/whisper.worker';
import type { WhisperSize } from './models';
import type { Backend } from './device';

export type { Segment };
export interface Handlers {
  phase(p: 'download' | 'decode' | 'transcribe'): void;
  progress(v: number, loaded?: number, total?: number): void;
  segments(s: Segment[], duration: number): void;
}

let worker: Worker | null = null;
let pending: ((e: Error) => void) | null = null;
const spawn = () => new Worker(new URL('../workers/whisper.worker.ts', import.meta.url), { type: 'module' });

export function cancel() { worker?.terminate(); worker = null; pending?.(new Error('cancel')); pending = null; }

async function decodeInPage(file: File): Promise<Float32Array> {
  // Fallback for codecs WebCodecs can't handle. Reads the whole file, so cap it.
  if (file.size > 400e6) throw new Error('unsupported codec');
  const ctx = new OfflineAudioContext(1, 1, 16000);
  const buf = await ctx.decodeAudioData(await file.arrayBuffer());
  const off = new OfflineAudioContext(1, Math.ceil(buf.duration * 16000), 16000);
  const src = off.createBufferSource();
  src.buffer = buf; src.connect(off.destination); src.start();
  return (await off.startRendering()).getChannelData(0);
}

export function transcribe(
  file: File, size: WhisperSize, language: string | null, backend: Backend, h: Handlers,
): Promise<{ segments: Segment[]; duration: number; backend: Backend; ms: number; language: string | null }> {
  worker ??= spawn();
  const w = worker;
  return new Promise((resolve, reject) => {
    pending = reject;
    w.onerror = (e) => { reject(new Error(e.message || 'worker crashed')); cancel(); };
    w.onmessage = async (e: MessageEvent<OutMsg>) => {
      const m = e.data;
      if (m.type === 'phase') h.phase(m.phase);
      else if (m.type === 'progress') h.progress(m.value, m.loaded, m.total);
      else if (m.type === 'segments') h.segments(m.segments, m.duration);
      else if (m.type === 'done') resolve(m);
      else if (m.type === 'error') reject(new Error(m.message));
      else if (m.type === 'decode-failed') {
        try {
          const pcm = await decodeInPage(file);
          w.postMessage({ type: 'run', pcm, size, language, backend } satisfies InMsg, [pcm.buffer]);
        } catch (err) { reject(err); }
      }
    };
    w.postMessage({ type: 'run', file, size, language, backend } satisfies InMsg);
  });
}
