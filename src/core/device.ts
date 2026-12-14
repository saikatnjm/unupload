// Device capability checks: decide backend and safe defaults before anything heavy loads.
export type Backend = 'webgpu' | 'wasm';

export async function detectBackend(): Promise<Backend> {
  const gpu = (navigator as any).gpu;
  if (!gpu) return 'wasm';
  try {
    const adapter = await gpu.requestAdapter();
    return adapter ? 'webgpu' : 'wasm';
  } catch {
    return 'wasm';
  }
}

export function isPhone(): boolean {
  const uad = (navigator as any).userAgentData;
  if (uad && typeof uad.mobile === 'boolean') return uad.mobile;
  return /Android|iPhone|iPad|Mobi/i.test(navigator.userAgent);
}

/** Rough RAM in GB (Chrome only; others report undefined → assume 4). */
export const deviceMemory = (): number => (navigator as any).deviceMemory ?? 4;
