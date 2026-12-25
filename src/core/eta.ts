// Smoothed time-left estimate from progress fractions (0..1).
export class Eta {
  private t0 = performance.now();
  private f0 = 0;
  private rate = 0; // fraction per ms, smoothed
  private last = performance.now();
  private lastF = 0;

  reset(f = 0) { this.t0 = this.last = performance.now(); this.f0 = this.lastF = f; this.rate = 0; }

  /** Returns seconds left, or null while there isn't enough signal. */
  update(f: number): number | null {
    const now = performance.now();
    const dt = now - this.last;
    if (dt > 250 && f > this.lastF) {
      const r = (f - this.lastF) / dt;
      this.rate = this.rate ? this.rate * 0.7 + r * 0.3 : r;
      this.last = now; this.lastF = f;
    }
    if (!this.rate || now - this.t0 < 1500 || f - this.f0 < 0.01) return null;
    return Math.max(0, (1 - f) / this.rate / 1000);
  }
}

export function fmtDuration(s: number): string {
  if (s < 60) return `${Math.max(1, Math.round(s))} s`;
  const m = Math.floor(s / 60), r = Math.round(s % 60);
  if (m < 60) return r ? `${m} min ${r} s` : `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

export const fmtMB = (bytes: number) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : `${Math.round(bytes / 1e6)} MB`);

/** Like fmtMB with one decimal, for results that must be compared with a size target. */
export const fmtSize = (bytes: number) => (bytes < 1e6 ? `${bytes < 1e4 ? Math.max(0.1, Math.round(bytes / 100) / 10) : Math.round(bytes / 1e3)} KB` : `${Math.round(bytes / 1e5) / 10} MB`);
