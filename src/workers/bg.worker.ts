/// <reference lib="webworker" />
// Background remover in a worker: MODNet portrait matting → full-size transparent PNG.
import { pipeline, env, RawImage } from '@huggingface/transformers';
import { MODEL_HOST, RUNTIME_HOST } from '../config/site';
import { MODNET } from '../core/models';

export type InMsg = { type: 'run'; file: File };
export type OutMsg =
  | { type: 'phase'; phase: 'download' | 'remove' }
  | { type: 'progress'; value: number; loaded?: number; total?: number }
  | { type: 'done'; png: Blob; width: number; height: number; ms: number }
  | { type: 'error'; message: string };

const post = (m: OutMsg) => (self as any).postMessage(m);
env.allowLocalModels = false;
env.remoteHost = MODEL_HOST;
const onnx = (env.backends as any).onnx;
onnx.wasm.wasmPaths = RUNTIME_HOST || `https://cdn.jsdelivr.net/npm/onnxruntime-web@${onnx.versions?.web}/dist/`;
if ((self as any).crossOriginIsolated) onnx.wasm.numThreads = Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2)));

// The library asks the network whether the model's files exist, even when it has them. Offline, answer from the saved copy.
(env as any).fetch = (url: string | URL, init?: RequestInit) => fetch(url, init).catch(async (e) => {
  const saved = 'caches' in self && (await (await caches.open('transformers-cache')).match(String(url).replace('/resolve/main/', `/resolve/${MODNET.rev}/`)));
  if (saved) return saved;
  throw e;
});

let remover: any = null;

async function load() {
  if (remover) return;
  post({ type: 'phase', phase: 'download' });
  remover = await pipeline('background-removal', MODNET.id, {
    revision: MODNET.rev,
    dtype: 'q8',
    device: 'wasm',
    progress_callback: (p: any) => {
      if (p.status === 'progress' && p.total && /\.onnx$/.test(p.file)) post({ type: 'progress', value: p.loaded / p.total, loaded: p.loaded, total: p.total });
    },
  } as any);
}

self.onmessage = async (e: MessageEvent<InMsg>) => {
  try {
    await load();
    post({ type: 'phase', phase: 'remove' });
    const t0 = performance.now();
    const img = await RawImage.fromBlob(e.data.file);
    const out: RawImage = await remover(img);
    const png = await out.toBlob('image/png');
    post({ type: 'done', png, width: out.width, height: out.height, ms: performance.now() - t0 });
  } catch (err: any) {
    post({ type: 'error', message: String(err?.message ?? err) });
  }
};
