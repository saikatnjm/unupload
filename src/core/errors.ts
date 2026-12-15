// Turn raw failures into one clear sentence that says what to do next.
export function friendlyError(e: unknown): string {
  const msg = String((e as any)?.message ?? e ?? '');
  if (/quota|QuotaExceeded/i.test(msg)) return 'Your browser is out of storage for the AI model. Free some space or try a smaller model.';
  if (/out of memory|Array buffer allocation|RangeError: (Array|Invalid typed array)|bad_alloc|OOM/i.test(msg))
    return 'Your device ran out of memory. Try a smaller model, a shorter file, or close other tabs.';
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return 'The AI model could not download. Check your connection and try again.';
  if (/CANNOT_ENCODE/.test(msg)) return 'Your browser can’t create this format. Try another format, or use Chrome or Edge.';
  if (/no video track/i.test(msg)) return 'This file has no video to convert. Pick an audio format such as MP3 instead.';
  if (/could not be decoded|source image/i.test(msg)) return 'This file isn’t a photo your browser can open. Try JPG, PNG or WebP.';
  if (/no (audio|video) track|NO_AUDIO/i.test(msg)) return 'This file has no audio track to work with.';
  if (/unsupported|not supported|codec|Unsupported/i.test(msg))
    return 'Your browser cannot decode this file format. Try MP4, MP3, WAV or WebM, or use Chrome.';
  if (/abort|cancel/i.test(msg)) return 'Stopped.';
  return 'Something went wrong. Try again, or use a smaller model.';
}
