/// <reference lib="webworker" />
// Video and audio converter: copy tracks into the new container when they fit, otherwise re-encode
// (browser encoders for video, Opus and PCM; LAME for MP3; libFLAC for FLAC; FFmpeg's AAC encoder where the browser has none).
// Output streams to an OPFS file, so large videos never sit in memory.
import {
  Input, BlobSource, ALL_FORMATS, Output, StreamTarget, Conversion, canEncodeAudio, canEncodeVideo, Quality, QUALITY_HIGH, EncodedPacketSink, type InputVideoTrack,
  Mp4OutputFormat, WebMOutputFormat, MovOutputFormat, MkvOutputFormat, Mp3OutputFormat, WavOutputFormat, FlacOutputFormat, OggOutputFormat,
} from 'mediabunny';
import { AUDIO_ONLY, type Target } from '../data/convert';
import { cleanScratch } from '../core/scratch';
import { sharpEnough } from '../core/bitrate';

// Firefox makes WebM about 7 times faster in "realtime" mode, at nearly the same quality (measured: 51 instead of 7 frames
// a second at 720p). The mode may drop frames in other browsers, and Mediabunny has no setting for it in a conversion.
if (/Firefox\//.test(navigator.userAgent) && typeof VideoEncoder !== 'undefined') {
  const configure = VideoEncoder.prototype.configure;
  VideoEncoder.prototype.configure = function (c) { return configure.call(this, /^vp/.test(c.codec) ? { ...c, latencyMode: 'realtime' } : c); };
}

export type InMsg =
  | { file: File; to: Target; height: number | null; kbps: number; outName: string }
  | { file: File; squeeze: true; limit: number | null; height: number | null; outName: string }; // video compressor: limit in bytes
export type OutMsg =
  | { type: 'progress'; value: number }
  | { type: 'again' } // the result was over the limit: encoding once more
  | { type: 'done'; file: File; ms: number; to?: 'mp4' | 'webm'; width?: number; height?: number; kept?: boolean }
  | { type: 'error'; message: string };

const post = (m: OutMsg) => (self as any).postMessage(m);
const FORMATS = { mp4: Mp4OutputFormat, webm: WebMOutputFormat, mov: MovOutputFormat, mkv: MkvOutputFormat, mp3: Mp3OutputFormat, wav: WavOutputFormat, flac: FlacOutputFormat, ogg: OggOutputFormat };

/** A fresh file in the browser's private storage. Removes leftovers from earlier runs so they don't eat the user's storage. */
async function openOut(outName: string) {
  const root = await navigator.storage.getDirectory();
  await cleanScratch(root, outName);
  const handle = await root.getFileHandle(outName, { create: true });
  const access = await (handle as any).createSyncAccessHandle();
  access.truncate(0);
  const writable = new WritableStream<{ data: Uint8Array; position: number }>({ write: (c) => { access.write(c.data, { at: c.position }); } });
  return { handle, access, writable };
}

// ---------- Video compressor ----------

const HEIGHTS = [2160, 1440, 1080, 720, 480, 360, 240];
/** Bits per pixel below which H.264 starts to fall apart; under it a smaller picture looks better. */
const MIN_BPP = 0.045;

/** Whether a fair share of the frames (in the first few thousand) come faster than 45 a second. */
async function hasFastPart(track: InputVideoTrack) {
  const times: number[] = [];
  for await (const p of new EncodedPacketSink(track).packets(undefined, undefined, { metadataOnly: true })) if (times.push(p.timestamp) >= 3000) break;
  times.sort((a, b) => a - b);
  return times.filter((t, i) => i && t - times[i - 1] < 1 / 45).length > times.length * 0.2;
}

async function squeeze({ file, limit, height, outName }: Extract<InMsg, { squeeze: true }>) {
  const t0 = performance.now();
  const open = () => new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const probe = open(), vt = await probe.getPrimaryVideoTrack(), at = await probe.getPrimaryAudioTrack();
  if (!vt) throw new Error('no video track');
  const W = vt.displayWidth, H = vt.displayHeight, short = Math.min(W, H);
  const keep = () => post({ type: 'done', file, ms: performance.now() - t0, kept: true, width: W, height: H });
  if (limit && file.size <= limit && !(height && height < short)) return keep();
  const dur = await probe.computeDuration(), stats = await vt.computePacketStats(200);
  if (!(dur > 0)) throw new Error('unsupported');
  // The encoder must know the frame rate, or it assumes 30 and spends twice the bits on 60 fps. Uneven rates (screen
  // recordings) average low, so round those up to keep fast parts smooth.
  const fps = [24000 / 1001, 24, 25, 30000 / 1001, 30, 48, 50, 60000 / 1001, 60].find((r) => Math.abs(r - stats.averagePacketRate) < 0.02)
    ?? ((await hasFastPart(vt)) ? 60 : 30);
  const to = (await canEncodeVideo('avc')) ? 'mp4' : 'webm';
  let vcodec = 'avc';
  if (to === 'webm') { vcodec = (await canEncodeVideo('vp9')) ? 'vp9' : 'vp8'; if (!(await canEncodeVideo(vcodec as any))) throw new Error('CANNOT_ENCODE'); }
  else if (!(await canEncodeAudio('aac'))) (await import('@mediabunny/aac-encoder')).registerAacEncoder();
  const acodec = to === 'mp4' ? 'aac' : 'opus';
  const aIn = at ? (await at.computePacketStats()).averageBitrate : 0;

  // Leave room for the container: about 12 bytes per frame and per audio packet.
  const room = limit ? ((limit * 0.98 - 20_000 - dur * (fps + 50) * 12) * 8) / dur : 0; // bits per second for picture and sound
  const aRate = !at ? 0 : [128_000, 96_000, 64_000, 48_000].find((r) => r <= room * 0.15) ?? 32_000;
  const keepAudio = !!at && at.codec === acodec && (!limit || aIn <= aRate * 1.1);
  let vRate = limit ? room - (keepAudio ? aIn : aRate) : 0;
  // No exact size: a good bitrate for the picture, and always clearly less than the original has.
  // Measured over the whole file: a still or black opening says nothing about the rest.
  const vIn = Math.max((file.size * 8) / dur - aIn, 50_000);
  // Already under the limit, only the resolution goes down: filling the limit would make the file bigger.
  if (limit && file.size <= limit) vRate = Math.min(vRate, vIn * 0.6);
  if (limit && vRate < 40_000) throw new Error('VIDEO_TARGET');

  const pixels = (s: number) => W * H * (s / short) ** 2;
  for (let attempt = 0; ; attempt++) {
    const top = Math.min(short, height ?? short);
    const rate = limit && fps > 33 && vRate < pixels(top) * fps * MIN_BPP ? 30 : fps; // 60 fps costs twice the bits
    const side = !limit ? top : [top, ...HEIGHTS.filter((h) => h < top)].find((s) => vRate >= pixels(s) * rate * MIN_BPP) ?? Math.min(top, 240);
    const { handle, access, writable } = await openOut(outName);
    try {
      const output = new Output({ format: new FORMATS[to](), target: new StreamTarget(writable as any, { chunked: true }) });
      const video: any = { codec: vcodec, forceTranscode: true, frameRate: rate, quality: new Quality({ bitrate: Math.round(limit ? vRate : Math.min(pixels(top) * fps * 0.08, vIn * 0.6)) }) };
      if (side < short) Object.assign(video, W >= H ? { height: side } : { width: side });
      const audio: any = !at || keepAudio ? {} : { codec: acodec, forceTranscode: true, quality: new Quality({ bitrate: limit ? aRate : 128_000 }) };
      const input = open(), v = await input.getPrimaryVideoTrack(), a = await input.getPrimaryAudioTrack();
      // Only the main picture and sound: extra tracks would eat the size.
      const conv = await Conversion.init({
        input, output,
        video: (t: any) => (t === v ? video : { discard: true }), audio: (t: any) => (t === a ? audio : { discard: true }),
      } as any);
      const lost = conv.discardedTracks.filter((d: any) => d.track === v || d.track === a);
      if (!conv.isValid || lost.length) throw new Error(lost.some((d: any) => d.reason === 'no_encodable_target_codec') ? 'CANNOT_ENCODE' : 'unsupported codec: ' + lost.map((d: any) => d.reason).join(', '));
      conv.onProgress = (p) => post({ type: 'progress', value: p });
      await conv.execute();
    } finally { access.flush(); access.close(); }
    const out = await handle.getFile();
    if (limit && out.size > limit) {
      if (attempt >= 4) throw new Error('VIDEO_TARGET');
      vRate *= (limit / out.size) * 0.95; // the encoder overshot: aim lower by the same factor
      post({ type: 'again' });
      continue;
    }
    if (out.size >= file.size) return keep();
    const made = await new Input({ source: new BlobSource(out), formats: ALL_FORMATS }).getPrimaryVideoTrack();
    return post({ type: 'done', file: out, ms: performance.now() - t0, to, width: made?.displayWidth ?? W, height: made?.displayHeight ?? H });
  }
}

self.onmessage = async (e: MessageEvent<InMsg>) => {
  if ('squeeze' in e.data) return squeeze(e.data).catch((err) => post({ type: 'error', message: String(err?.message ?? err) }));
  const { file, to, height, kbps, outName } = e.data;
  const t0 = performance.now();
  try {
    const audioOnly = AUDIO_ONLY.includes(to);
    if (to === 'mp3') (await import('@mediabunny/mp3-encoder')).registerMp3Encoder();
    if (to === 'flac') (await import('@mediabunny/flac-encoder')).registerFlacEncoder();
    if (['mp4', 'mov', 'mkv'].includes(to) && !(await canEncodeAudio('aac'))) (await import('@mediabunny/aac-encoder')).registerAacEncoder();

    const { handle, access, writable } = await openOut(outName);

    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const vt = await input.getPrimaryVideoTrack();
    if (!vt && !(await input.getPrimaryAudioTrack())) throw new Error('NO_AUDIO');
    if (!audioOnly && !vt) throw new Error('no video track');
    const output = new Output({ format: new FORMATS[to](), target: new StreamTarget(writable as any, { chunked: true }) });
    // Only ever scale down, never up.
    const shrink = vt && height && height < Math.min(vt.displayWidth, vt.displayHeight) ? height : null;
    const at = await input.getPrimaryAudioTrack();
    // Codecs people's players expect for each container. Matching source codecs are copied (fast, lossless).
    const vKeep: Partial<Record<Target, string[]>> = { mp4: ['avc', 'hevc'], mov: ['avc', 'hevc'], webm: ['vp8', 'vp9', 'av1'] };
    const vMake: Partial<Record<Target, string[]>> = { mp4: ['avc', 'hevc'], mov: ['avc', 'hevc'], webm: ['vp9', 'vp8', 'av1'] }; // first one this browser can encode
    const aKeep: Partial<Record<Target, string[]>> = { mp4: ['aac', 'mp3'], mov: ['aac', 'mp3'], webm: ['opus', 'vorbis'], ogg: ['opus', 'vorbis'] };
    const aMake: Partial<Record<Target, string>> = { mp4: 'aac', mov: 'aac', webm: 'opus', ogg: 'opus', mp3: 'mp3', wav: 'pcm-s16', flac: 'flac' };
    const video: any = audioOnly ? { discard: true } : {};
    if (!audioOnly) {
      if (shrink) Object.assign(video, vt!.displayWidth >= vt!.displayHeight ? { height: shrink } : { width: shrink });
      if (vMake[to] && !vKeep[to]!.includes(vt!.codec ?? '')) {
        for (const c of vMake[to]!) if (await canEncodeVideo(c as any)) { video.codec = c; break; }
        if (!video.codec) throw new Error('CANNOT_ENCODE');
      }
      if (video.codec || shrink) {
        const W = vt!.displayWidth, H = vt!.displayHeight, k = shrink ? shrink / Math.min(W, H) : 1;
        video.quality = sharpEnough(file, await input.computeDuration(), W * H * k * k);
      }
    }
    const audio: any = {};
    if (to === 'mp3') Object.assign(audio, { codec: 'mp3', bitrate: kbps * 1000 });
    else if (aMake[to] && !(aKeep[to] ?? []).includes(at?.codec ?? '')) Object.assign(audio, { codec: aMake[to], quality: QUALITY_HIGH });
    const conv = await Conversion.init({ input, output, video, audio, tracks: audioOnly ? 'primary' : 'all' } as any);
    // Never hand back a "video" without its picture (or sound): a dropped track is a failure, not a smaller file.
    const lost = conv.discardedTracks.filter((d: any) => d.reason !== 'discarded_by_user' && (d.track === vt || d.track === at));
    if (lost.length) throw new Error(lost.some((d: any) => d.reason === 'no_encodable_target_codec') ? 'CANNOT_ENCODE' : 'unsupported codec: ' + lost.map((d: any) => d.reason).join(', '));
    if (!conv.isValid) {
      const why = conv.discardedTracks.map((d: any) => d.reason);
      throw new Error(why.includes('no_encodable_target_codec') ? 'CANNOT_ENCODE' : 'unsupported codec: ' + why.join(', '));
    }
    conv.onProgress = (p) => post({ type: 'progress', value: p });
    await conv.execute();
    access.flush(); access.close();
    post({ type: 'done', file: await handle.getFile(), ms: performance.now() - t0 });
  } catch (err: any) {
    post({ type: 'error', message: String(err?.message ?? err) });
  }
};
