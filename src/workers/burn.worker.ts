/// <reference lib="webworker" />
// Burn subtitles into a video: decode → draw frame + caption on a canvas → encode (browser H.264/VP9).
// Output streams to an OPFS file, so large videos never sit in memory.
import { Input, BlobSource, ALL_FORMATS, Output, Mp4OutputFormat, StreamTarget, Conversion } from 'mediabunny';
import type { Segment } from './whisper.worker';
import { fitLines } from '../core/captions';
import { cleanScratch } from '../core/scratch';
import { sharpEnough } from '../core/bitrate';

export type BurnIn = { file: File; cues: Segment[]; outName: string };
export type BurnOut =
  | { type: 'progress'; value: number }
  | { type: 'done'; file: File; ms: number }
  | { type: 'error'; message: string };

const post = (m: BurnOut) => (self as any).postMessage(m);

let shown = '', lines: string[] = [];
function drawCaption(ctx: OffscreenCanvasRenderingContext2D, text: string, w: number, h: number) {
  const size = Math.round(Math.min(w, h) * 0.055);
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.18;
  ctx.strokeStyle = 'rgba(0,0,0,.85)';
  ctx.fillStyle = '#fff';
  if (shown !== `${w} ${text}`) { shown = `${w} ${text}`; lines = fitLines(text, (l) => ctx.measureText(l).width <= w * 0.92); }
  let y = h - Math.round(h * 0.07);
  for (let i = lines.length - 1; i >= 0; i--) {
    ctx.strokeText(lines[i], w / 2, y, w * 0.92);
    ctx.fillText(lines[i], w / 2, y, w * 0.92);
    y -= size * 1.2;
  }
}

self.onmessage = async (e: MessageEvent<BurnIn>) => {
  const { file, cues, outName } = e.data;
  const t0 = performance.now();
  try {
    const root = await navigator.storage.getDirectory();
    // Remove leftovers from earlier runs so they don't eat the user's storage.
    await cleanScratch(root, outName);
    const handle = await root.getFileHandle(outName, { create: true });
    const access = await (handle as any).createSyncAccessHandle();
    access.truncate(0);
    const writable = new WritableStream<{ data: Uint8Array; position: number }>({
      write: (c) => { access.write(c.data, { at: c.position }); },
    });

    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const output = new Output({ format: new Mp4OutputFormat(), target: new StreamTarget(writable as any, { chunked: true }) });
    const vt = await input.getPrimaryVideoTrack();
    if (!vt) throw new Error('no video track');
    const quality = sharpEnough(file, await input.computeDuration(), vt.displayWidth * vt.displayHeight);
    let canvas: OffscreenCanvas | null = null, ctx: OffscreenCanvasRenderingContext2D | null = null;
    let ci = 0;
    const conv = await Conversion.init({
      input, output,
      video: {
        forceTranscode: true,
        quality,
        process: (s) => {
          const rot = s.rotation % 180 !== 0;
          const w = rot ? s.displayHeight : s.displayWidth, h = rot ? s.displayWidth : s.displayHeight;
          if (!canvas || canvas.width !== w || canvas.height !== h) { canvas = new OffscreenCanvas(w, h); ctx = canvas.getContext('2d')!; }
          s.drawWithFit(ctx!, { fit: 'contain' });
          const t = s.timestamp;
          while (ci < cues.length && cues[ci].end <= t) ci++;
          const c = cues[ci];
          if (c && c.start <= t) drawCaption(ctx!, c.text, w, h);
          return canvas;
        },
      },
    } as any);
    if (!conv.isValid) throw new Error('unsupported codec: ' + conv.discardedTracks.map((d: any) => d.reason).join(', '));
    conv.onProgress = (p) => post({ type: 'progress', value: p });
    await conv.execute();
    access.flush(); access.close();
    post({ type: 'done', file: await handle.getFile(), ms: performance.now() - t0 });
  } catch (err: any) {
    post({ type: 'error', message: String(err?.message ?? err) });
  }
};
