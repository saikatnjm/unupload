/// <reference lib="webworker" />
// Video and audio converter: copy tracks into the new container when they fit, otherwise re-encode
// (browser encoders for video, Opus and PCM; LAME for MP3; libFLAC for FLAC; FFmpeg's AAC encoder where the browser has none).
// Output streams to an OPFS file, so large videos never sit in memory.
import {
  Input, BlobSource, ALL_FORMATS, Output, StreamTarget, Conversion, canEncodeAudio, canEncodeVideo, QUALITY_HIGH,
  Mp4OutputFormat, WebMOutputFormat, MovOutputFormat, MkvOutputFormat, Mp3OutputFormat, WavOutputFormat, FlacOutputFormat, OggOutputFormat,
} from 'mediabunny';
import { AUDIO_ONLY, type Target } from '../data/convert';

export type InMsg = { file: File; to: Target; height: number | null; kbps: number; outName: string };
export type OutMsg =
  | { type: 'progress'; value: number }
  | { type: 'done'; file: File; ms: number }
  | { type: 'error'; message: string };

const post = (m: OutMsg) => (self as any).postMessage(m);
const FORMATS = { mp4: Mp4OutputFormat, webm: WebMOutputFormat, mov: MovOutputFormat, mkv: MkvOutputFormat, mp3: Mp3OutputFormat, wav: WavOutputFormat, flac: FlacOutputFormat, ogg: OggOutputFormat };

self.onmessage = async (e: MessageEvent<InMsg>) => {
  const { file, to, height, kbps, outName } = e.data;
  const t0 = performance.now();
  try {
    const audioOnly = AUDIO_ONLY.includes(to);
    if (to === 'mp3') (await import('@mediabunny/mp3-encoder')).registerMp3Encoder();
    if (to === 'flac') (await import('@mediabunny/flac-encoder')).registerFlacEncoder();
    if (['mp4', 'mov', 'mkv'].includes(to) && !(await canEncodeAudio('aac'))) (await import('@mediabunny/aac-encoder')).registerAacEncoder();

    const root = await navigator.storage.getDirectory();
    // Remove leftovers from earlier runs so they don't eat the user's storage.
    for await (const k of (root as any).keys()) if (k.startsWith('unupload-') && k !== outName) await root.removeEntry(k).catch(() => {});
    const handle = await root.getFileHandle(outName, { create: true });
    const access = await (handle as any).createSyncAccessHandle();
    access.truncate(0);
    const writable = new WritableStream<{ data: Uint8Array; position: number }>({ write: (c) => { access.write(c.data, { at: c.position }); } });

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
      if (video.codec || shrink) video.quality = QUALITY_HIGH; // re-encoding: keep it sharp
    }
    const audio: any = {};
    if (to === 'mp3') Object.assign(audio, { codec: 'mp3', bitrate: kbps * 1000 });
    else if (aMake[to] && !(aKeep[to] ?? []).includes(at?.codec ?? '')) Object.assign(audio, { codec: aMake[to], quality: QUALITY_HIGH });
    const conv = await Conversion.init({ input, output, video, audio } as any);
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
