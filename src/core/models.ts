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
