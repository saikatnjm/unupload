// Pass a file picked on the home page to a tool page (same origin, stays on this device: IndexedDB).
const DB = 'unupload-handoff';
const open = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('f');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const tx = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) => {
  const db = await open();
  return new Promise<T>((ok, no) => { const q = fn(db.transaction('f', mode).objectStore('f')); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
};

export const give = (f: File) => tx('readwrite', (s) => s.put(f, 'file'));

/** The handed-over file, once (it is deleted as it is read). Only looks when the URL says so. */
export async function take(): Promise<File | null> {
  if (!new URLSearchParams(location.search).has('f')) return null;
  history.replaceState(null, '', location.pathname);
  try {
    const f = await tx<File | undefined>('readonly', (s) => s.get('file'));
    await tx('readwrite', (s) => s.delete('file'));
    return f ?? null;
  } catch { return null; }
}
