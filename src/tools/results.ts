// Small helpers shared by tool result panels.
const NAMES = new Intl.DisplayNames(['en'], { type: 'language' });
const fmt = (s: number) => (s < 60 ? `${Math.max(1, Math.round(s))} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`);

/** "11 s of English audio in 4 s (2.8× real time, GPU)" */
export function readyIn(ms: number, backend: string, duration: number, language: string | null) {
  const took = ms / 1000;
  let lang = '';
  try { lang = language ? NAMES.of(language) + ' ' : ''; } catch {}
  return `${fmt(duration)} of ${lang}audio in ${fmt(took)} (${(duration / took).toFixed(1)}× real time, ${backend === 'webgpu' ? 'GPU' : 'CPU'})`;
}
