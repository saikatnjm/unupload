// Main-thread side of the vocal remover worker: start, cancel, and fall back to decodeAudioData.
import type { InMsg, OutMsg } from '../workers/separate.worker';

export interface Handlers { phase(p: 'download' | 'decode' | 'separate'): void; progress(v: number, loaded?: number, total?: number): void }
export type Result = { vocals: Blob; music: Blob; duration: number; ms: number };

let worker: Worker | null = null;
let pending: ((e: Error) => void) | null = null;
const spawn = () => new Worker(new URL('../workers/separate.worker.ts', import.meta.url), { type: 'module' });

export function cancel() { worker?.terminate(); worker = null; pending?.(new Error('cancel')); pending = null; }

async function decodeInPage(file: File): Promise<[Float32Array, Float32Array]> {
  // Fallback for codecs WebCodecs can't handle. Reads the whole file, so cap it.
  if (file.size > 300e6) throw new Error('unsupported codec');
  const buf = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await file.arrayBuffer());
  const off = new OfflineAudioContext(2, Math.ceil(buf.duration * 44100), 44100);
  const src = off.createBufferSource();
  src.buffer = buf; src.connect(off.destination); src.start();
  const r = await off.startRendering();
  return [r.getChannelData(0), r.getChannelData(1)];
}

export function separate(file: File, h: Handlers): Promise<Result> {
  worker ??= spawn();
  const w = worker;
  return new Promise((resolve, reject) => {
    pending = reject;
    w.onerror = (e) => { reject(new Error(e.message || 'worker crashed')); cancel(); };
    w.onmessage = async (e: MessageEvent<OutMsg>) => {
      const m = e.data;
      if (m.type === 'phase') h.phase(m.phase);
      else if (m.type === 'progress') h.progress(m.value, m.loaded, m.total);
      else if (m.type === 'done') resolve(m);
      else if (m.type === 'error') reject(new Error(m.message));
      else if (m.type === 'decode-failed') {
        try {
          const pcm = await decodeInPage(file);
          w.postMessage({ type: 'run', pcm } satisfies InMsg, [pcm[0].buffer, pcm[1].buffer]);
        } catch (err) { reject(err); }
      }
    };
    w.postMessage({ type: 'run', file } satisfies InMsg);
  });
}
