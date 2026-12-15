// Main-thread side of the background remover worker.
import type { InMsg, OutMsg } from '../workers/bg.worker';

export interface Handlers { phase(p: 'download' | 'remove'): void; progress(v: number, loaded?: number, total?: number): void }
export type Result = { png: Blob; width: number; height: number; ms: number };

let worker: Worker | null = null;
let pending: ((e: Error) => void) | null = null;
const spawn = () => new Worker(new URL('../workers/bg.worker.ts', import.meta.url), { type: 'module' });

export function cancel() { worker?.terminate(); worker = null; pending?.(new Error('cancel')); pending = null; }

export function removeBackground(file: File, h: Handlers): Promise<Result> {
  worker ??= spawn();
  const w = worker;
  return new Promise((resolve, reject) => {
    pending = reject;
    w.onerror = (e) => { reject(new Error(e.message || 'worker crashed')); cancel(); };
    w.onmessage = (e: MessageEvent<OutMsg>) => {
      const m = e.data;
      if (m.type === 'phase') h.phase(m.phase);
      else if (m.type === 'progress') h.progress(m.value, m.loaded, m.total);
      else if (m.type === 'done') resolve(m);
      else if (m.type === 'error') reject(new Error(m.message));
    };
    w.postMessage({ type: 'run', file } satisfies InMsg);
  });
}
