// Store-only ZIP writer: photos, PDFs and DOCX parts gain nothing (or very little) from being squeezed again. No dependency.
const table = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export const crc32 = (d: Uint8Array, c = 0) => { c = ~c; for (let i = 0; i < d.length; i++) c = table[(c ^ d[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };

interface Entry { name: string; body: BlobPart; size: number; crc: number }

function pack(entries: Entry[], type: string): Blob {
  const enc = new TextEncoder(), now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const chunks: BlobPart[] = [], central: BlobPart[] = [];
  let offset = 0, dir = 0;
  for (const { name, body, size, crc } of entries) {
    const n = enc.encode(name);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); // UTF-8 names
    h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true);
    h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, n.length, true);
    chunks.push(h.buffer, n, body);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true);
    c.setUint32(20, size, true); c.setUint32(24, size, true); c.setUint16(28, n.length, true); c.setUint32(42, offset, true);
    central.push(c.buffer, n);
    offset += 30 + n.length + size; dir += 46 + n.length;
  }
  if (offset + dir > 0xffffffff || entries.length > 0xffff) throw new Error('ZIP_TOO_BIG'); // the plain ZIP format stops at 4 GB
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, entries.length, true); e.setUint16(10, entries.length, true);
  e.setUint32(12, dir, true); e.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, e.buffer], { type });
}

export const zipText = (files: [string, string][], type: string) => pack(files.map(([name, text]) => {
  const d = new TextEncoder().encode(text);
  return { name, body: d, size: d.length, crc: crc32(d) };
}), type);

/** ZIP of finished files. Same names get " (2)", " (3)"… so nothing is overwritten when it is unpacked. */
export async function zipFiles(files: { name: string; blob: Blob }[]): Promise<Blob> {
  const used = new Set<string>(), out: Entry[] = [];
  for (const { name, blob } of files) {
    let n = name.replace(/[\\/]/g, '_');
    for (let i = 2; used.has(n.toLowerCase()); i++) n = name.replace(/[\\/]/g, '_').replace(/(\.[^.]+)?$/, ` (${i})$1`);
    used.add(n.toLowerCase());
    let crc = 0;
    for (let at = 0; at < blob.size; at += 8e6) crc = crc32(new Uint8Array(await blob.slice(at, at + 8e6).arrayBuffer()), crc);
    out.push({ name: n, body: blob, size: blob.size, crc });
  }
  return pack(out, 'application/zip');
}
