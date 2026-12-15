import { MODEL_HOST } from '../config/site';
import type { Backend } from './device';

export type WhisperSize = 'tiny' | 'base' | 'small';

// Sizes in MB of the files actually downloaded (8-bit quantized encoder + merged decoder).
export const WHISPER: Record<WhisperSize, { id: string; label: string; mb: number; note: string }> = {
  tiny: { id: 'onnx-community/whisper-tiny', label: 'Tiny', mb: 41, note: 'fastest' },
  base: { id: 'onnx-community/whisper-base', label: 'Base', mb: 77, note: 'balanced' },
  small: { id: 'onnx-community/whisper-small', label: 'Small', mb: 249, note: 'most accurate' },
};

export const whisperDtype = (_b: Backend) => ({ encoder_model: 'q8', decoder_model_merged: 'q8' }) as const;

/** True if the model's files are already in the browser cache (so no download is needed). */
export async function isCached(size: WhisperSize): Promise<boolean> {
  try {
    if (!('caches' in self)) return false;
    const c = await caches.open('transformers-cache');
    const url = `${MODEL_HOST}${WHISPER[size].id}/resolve/main/onnx/decoder_model_merged_quantized.onnx`;
    return !!(await c.match(url));
  } catch {
    return false;
  }
}

// Vocal remover: Deezer's official Spleeter 2-stem model (MIT), converted to ONNX by sherpa-onnx's
// Apache-2.0 script. Pinned to a commit so the files can never change under us.
export const SPLEETER = {
  repo: 'csukuangfj/sherpa-onnx-spleeter-2stems-fp16',
  rev: '93ba771920ade509f8cbd6825b1a90856c797e08', // checked: same outputs as our own conversion of Deezer's v1.4.0 2stems.tar.gz
  files: { vocals: 'vocals.fp16.onnx', accompaniment: 'accompaniment.fp16.onnx' },
  mb: 39,
};
export const spleeterUrl = (f: string) => `${MODEL_HOST}${SPLEETER.repo}/resolve/${SPLEETER.rev}/${f}`;

// Background remover: MODNet portrait matting (code and models Apache-2.0 per its authors), 8-bit ONNX.
export const MODNET = { id: 'Xenova/modnet', rev: 'fa2fa546052fba4c08921230a26cc69a333fca12', mb: 7 };
