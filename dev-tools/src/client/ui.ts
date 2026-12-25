export const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;
export const num = (n: number) => n.toLocaleString('en-US');
export const size = (n: number) => (n < 1000 ? `${n} B` : n < 1e6 ? `${(n / 1e3).toFixed(1)} KB` : `${(n / 1e6).toFixed(1)} MB`);

/** Creates an element with text. Pasted data only ever reaches the page as text, never as HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: (string | Node)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids);
  return e;
}
/** The line with a mistake in it. It can be wider than the screen, so the keyboard must be able to scroll it. */
export function excerpt(...kids: (string | Node)[]): HTMLElement {
  const e = el('pre', 'excerpt', ...kids);
  e.tabIndex = 0; e.setAttribute('role', 'region'); e.setAttribute('aria-label', 'The place with the problem');
  return e;
}
const timers = new WeakMap<HTMLElement, number>();
/** Shows a short result on the button itself, and to screen readers. */
export function flash(b: HTMLElement, text: string): void {
  b.dataset.label ??= b.textContent ?? '';
  b.style.minWidth = b.offsetWidth + 'px';
  b.textContent = text;
  $('#live').textContent = text;
  clearTimeout(timers.get(b));
  timers.set(b, window.setTimeout(() => { b.textContent = b.dataset.label!; }, 1600));
}
export async function copy(b: HTMLElement, text: string | Promise<string>): Promise<void> {
  try { const t = await text; if (!t) { flash(b, 'Nothing to copy'); return; } await navigator.clipboard.writeText(t); flash(b, 'Copied'); }
  catch { flash(b, 'Copy failed'); }
}
export function save(blob: Blob, name: string): void {
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
// Some browsers still list old zone names. People look for the current ones.
const RENAMED: Record<string, string> = { 'Asia/Calcutta': 'Asia/Kolkata', 'Asia/Katmandu': 'Asia/Kathmandu', 'Asia/Saigon': 'Asia/Ho_Chi_Minh', 'Asia/Rangoon': 'Asia/Yangon', 'Europe/Kiev': 'Europe/Kyiv', 'America/Buenos_Aires': 'America/Argentina/Buenos_Aires', 'America/Godthab': 'America/Nuuk', 'Atlantic/Faeroe': 'Atlantic/Faroe', 'Africa/Asmera': 'Africa/Asmara', 'Pacific/Truk': 'Pacific/Chuuk', 'Pacific/Ponape': 'Pacific/Pohnpei', 'Pacific/Enderbury': 'Pacific/Kanton' };
function modern(z: string): string {
  const n = RENAMED[z];
  if (!n) return z;
  try { new Intl.DateTimeFormat('en', { timeZone: n }); return n; } catch { return z; }
}
/** Lists every time zone, the visitor's own first. Returns that one. */
export function fillZones(sel: HTMLSelectElement): string {
  const local = modern(Intl.DateTimeFormat().resolvedOptions().timeZone), all = [...new Set(Intl.supportedValuesOf('timeZone').map(modern))].sort();
  sel.append(new Option(`${local.replaceAll('_', ' ')} (your time zone)`, local), ...(local === 'UTC' ? [] : [new Option('UTC', 'UTC')]));
  for (const z of all) if (z !== local && z !== 'UTC') sel.append(new Option(z.replaceAll('_', ' '), z));
  return local;
}
export const radio = (name: string) => document.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)!.value;
export const onRadio = (name: string, f: () => void) => document.querySelectorAll(`input[name="${name}"]`).forEach((r) => r.addEventListener('change', f));

export const KEPT = 'This text has Windows line breaks (CR LF). They are kept until you edit the box.';
export const GONE = 'Part of this page could not be loaded. Check your connection, then reload the page.';
/** Waits for the newest piece of work, also when an older one is replaced while waiting. */
export async function latest(get: () => Promise<void>): Promise<void> {
  let j: Promise<void>;
  do { j = get(); await j.catch(() => {}); } while (get() !== j);
}
// Work that newer input replaced is dropped on purpose. That is not an error.
if (typeof document !== 'undefined') addEventListener('unhandledrejection', (e) => { if ((e.reason as Error)?.message === 'cancelled') e.preventDefault(); });
/** Promise calls to a worker. A crashed worker (usually out of memory) rejects everything that is waiting. */
export class Rpc {
  private w: Worker | null = null; private id = 0; private wait = new Map<number, [(v: any) => void, (e: Error) => void]>();
  private url: string;
  constructor(url: string) { this.url = url; }
  get busy(): boolean { return this.wait.size > 0; }
  reset(): void {
    this.w?.terminate(); this.w = null;
    const old = [...this.wait.values()]; this.wait.clear();
    for (const [, no] of old) no(new Error('cancelled'));
  }
  call<T>(op: string, arg?: unknown): Promise<T> {
    if (!this.w) {
      this.w = new Worker(this.url, { type: 'module' });
      this.w.onmessage = ({ data }) => { const p = this.wait.get(data.id); this.wait.delete(data.id); if (data.error !== undefined) p?.[1](new Error(data.error)); else p?.[0](data.result); };
      this.w.onerror = (e) => {
        e.preventDefault();
        this.w?.terminate(); this.w = null;
        const old = [...this.wait.values()]; this.wait.clear();
        for (const [, no] of old) no(new Error(e instanceof ErrorEvent && e.message ? 'crashed' : 'gone')); // no message: the worker file itself did not load
      };
    }
    const id = ++this.id;
    return new Promise<T>((ok, no) => { this.wait.set(id, [ok, no]); this.w!.postMessage({ id, op, arg }); });
  }
}
/** The worker side of Rpc. */
export function serve(ops: Record<string, (arg: any) => unknown>): void {
  self.onmessage = async ({ data }) => {
    try { self.postMessage({ id: data.id, result: await ops[data.op](data.arg) }); }
    catch (e) { self.postMessage({ id: data.id, error: e instanceof Error ? e.message : String(e) }); }
  };
}
