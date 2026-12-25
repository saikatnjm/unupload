// Finished videos wait in the browser's private storage until they are downloaded.
// The tab that made one holds a lock with its name, so a run in another tab doesn't clean it away. Closing the tab frees it.
let release: (() => void) | null = null, savedAt = 0;

/** Call when a download starts: saving a large file takes a while, so it stays for two more minutes. */
export const saving = () => { savedAt = Date.now(); };

/** Page side: a name for the next result. This tab's previous result may be cleaned up from now on. */
export function scratchName(ext: string): string {
  const old = release, wait = savedAt + 120_000 - Date.now();
  if (old && wait > 0) setTimeout(old, wait); else old?.();
  release = null; savedAt = 0;
  const name = `unupload-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
  navigator.locks?.request(name, () => new Promise<void>((ok) => { release = ok; })).catch(() => {});
  return name;
}

/** Page side: clean up when a tool opens, and after Cancel (then `drop` lets this tab's file go too). */
export async function tidy(drop = false) {
  if (drop) { release?.(); release = null; await new Promise((ok) => setTimeout(ok, 1000)); } // the stopped worker needs a moment to let go of its file
  if (navigator.locks) await navigator.storage?.getDirectory?.().then((root) => cleanScratch(root, '')).catch(() => {});
}

/** Remove leftovers no open tab holds, so they don't eat the user's storage. */
export async function cleanScratch(root: FileSystemDirectoryHandle, keep: string) {
  const held = new Set((await navigator.locks?.query().catch(() => null))?.held?.map((l) => l.name));
  for await (const k of (root as any).keys()) if (k.startsWith('unupload-') && k !== keep && !held.has(k)) await root.removeEntry(k).catch(() => {});
}
