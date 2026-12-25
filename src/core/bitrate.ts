import { Quality, QUALITY_HIGH } from 'mediabunny';

/** High quality, but not many times the original's bitrate: a quiet lecture would grow fourfold and look the same. */
export function sharpEnough(file: File, seconds: number, outPixels: number): Quality {
  const cap = seconds > 0 ? Math.max(((file.size * 8) / seconds) * 1.7, 300_000) : Infinity;
  // QUALITY_HIGH is about 0.1 bits per pixel at 30 frames a second.
  return cap < outPixels * 3 ? new Quality({ bitrate: Math.round(cap) }) : QUALITY_HIGH;
}
