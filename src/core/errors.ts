// Turn raw failures into one clear sentence that says what to do next.
export function friendlyError(e: unknown): string {
  const msg = String((e as any)?.message ?? e ?? '');
  if (/PDF_LOCKED/.test(msg)) return 'This PDF is protected, so it can’t be changed here. Remove the protection in your PDF reader first, then try again.';
  if (/PDF_BROKEN/.test(msg)) return 'This file is damaged or isn’t a PDF, so it can’t be opened.';
  if (/BAD_IMAGE/.test(msg)) return 'This file is damaged or isn’t a photo your browser can open. Try JPG, PNG, WebP, AVIF or HEIC.';
  if (/ANIMATED/.test(msg)) return 'This picture is animated, and compressing it would drop the animation. It was left as it is.';
  if (/no .?moov|invalid or incomplete/i.test(msg)) return 'This file is damaged or incomplete, so it can’t be opened.';
  if (/BAD_SIZE/.test(msg)) return 'Type a size above zero, for example 150 KB.';
  if (/VIDEO_TARGET/.test(msg)) return 'This video is too long to fit in that size and still be watchable. Pick a larger size.';
  if (/TARGET_TOO_SMALL/.test(msg)) return 'This picture can’t be made that small. Pick a larger size.';
  if (/ZIP_TOO_BIG/.test(msg)) return 'These files are over 4 GB together, which is too big for one ZIP. Download them one by one.';
  if (/quota|QuotaExceeded/i.test(msg)) return 'Your browser is out of storage. Free some space, or try a smaller model or file.';
  if (/out of memory|Array buffer allocation|RangeError: (Array|Invalid typed array)|bad_alloc|OOM/i.test(msg))
    return 'Your device ran out of memory. Try a smaller file or model, or close other tabs.';
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return 'A part of this tool could not download. Check your connection and try again.';
  if (/CANNOT_ENCODE/.test(msg)) return 'Your browser can’t create this format. Try another format, or use Chrome or Edge.';
  if (/no video track/i.test(msg)) return 'This file has no video to convert. Pick an audio format such as MP3 instead.';
  if (/could not be decoded|source image/i.test(msg)) return 'This file isn’t a photo your browser can open. Try JPG, PNG or WebP.';
  if (/no (audio|video) track|NO_AUDIO/i.test(msg)) return 'This file has no audio track to work with.';
  if (/undecodable_source_codec/.test(msg)) return 'Your browser can’t decode the video or sound format in this file. iPhone videos often use HEVC, which many browsers can’t open: try Safari, or another device.';
  if (/unsupported|not supported|codec|Unsupported/i.test(msg))
    return 'Your browser cannot decode this file format. Try MP4, MP3, WAV or WebM, or use Chrome.';
  if (/worker crashed/.test(msg)) return 'This tool could not start or stopped suddenly. Reload the page and try again.';
  if (/abort|cancel/i.test(msg)) return 'Stopped.';
  return 'Something went wrong. Try again, or try another file.';
}
