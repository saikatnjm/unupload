// UUID versions 4 and 7 (RFC 9562), made from crypto.getRandomValues, and an inspector for any version.

const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));
export function stringify(b: Uint8Array, o = 0): string {
  const h = (i: number) => HEX[b[o + i]];
  return h(0) + h(1) + h(2) + h(3) + '-' + h(4) + h(5) + '-' + h(6) + h(7) + '-' + h(8) + h(9) + '-' + h(10) + h(11) + h(12) + h(13) + h(14) + h(15);
}
function random(n: number): Uint8Array {
  const b = new Uint8Array(n);
  for (let i = 0; i < n; i += 65536) crypto.getRandomValues(b.subarray(i, Math.min(n, i + 65536))); // 65,536 bytes is the per-call limit
  return b;
}
export function v4(count: number): string[] {
  const b = random(count * 16), out = new Array<string>(count);
  for (let i = 0, o = 0; i < count; i++, o += 16) {
    b[o + 6] = (b[o + 6] & 0x0f) | 0x40;
    b[o + 8] = (b[o + 8] & 0x3f) | 0x80;
    out[i] = stringify(b, o);
  }
  return out;
}

// RFC 9562 section 6.2, method 2: within one millisecond the 74 random bits go up by a random amount,
// so every ID in this tab sorts after the one before it.
let last = -1, a = 0, hi = 0, lo = 0; // a: 12 bits, hi: 30 bits, lo: 32 bits
export function v7(count: number, now: () => number = Date.now): string[] {
  const out = new Array<string>(count), r = new DataView(random(count * 12).buffer), b = new Uint8Array(16), v = new DataView(b.buffer);
  for (let i = 0; i < count; i++) {
    const t = now(), x = r.getUint32(i * 12), y = r.getUint32(i * 12 + 4), z = r.getUint32(i * 12 + 8);
    if (t > last) { last = t; a = x & 0xfff; hi = y >>> 2; lo = z; }
    else {
      lo += z + 1;
      if (lo > 0xffffffff) { lo -= 0x100000000; if (++hi > 0x3fffffff) { hi = 0; if (++a > 0xfff) { a = 0; last++; } } }
    }
    v.setUint16(0, Math.floor(last / 0x100000000)); v.setUint32(2, last >>> 0);
    v.setUint16(6, 0x7000 | a); v.setUint32(8, (0x80000000 | hi) >>> 0); v.setUint32(12, lo);
    out[i] = stringify(b);
  }
  return out;
}

export interface Style { upper: boolean; hyphens: boolean; wrap: 'none' | 'braces' | 'single' | 'double'; comma: boolean }
export function render(ids: string[], s: Style): string {
  const [l, r] = { none: ['', ''], braces: ['{', '}'], single: ["'", "'"], double: ['"', '"'] }[s.wrap];
  return ids.map((x) => { if (!s.hyphens) x = x.replaceAll('-', ''); if (s.upper) x = x.toUpperCase(); return l + x + r; }).join(s.comma ? ',\n' : '\n');
}

export interface Info { ok: true; id: string; version: number | null; variant: string; title: string; about: string; time: number | null; facts: [string, string][] }
export interface Bad { ok: false; why: string }

const ABOUT: Record<number, string> = {
  1: 'Made from the time and usually a network card address.', 2: 'DCE Security version. Rare.', 3: 'Made from a name with MD5. The same name always gives the same UUID.',
  4: 'Random. It carries no information.', 5: 'Made from a name with SHA-1. The same name always gives the same UUID.', 6: 'Like version 1, reordered so that it sorts by time.',
  7: 'Starts with the creation time in milliseconds, then random bits. It sorts by time.', 8: 'Custom layout. Its meaning depends on whoever made it.',
};
export function inspectUuid(input: string): Info | Bad {
  let s = input.trim();
  if (!s) return { ok: false, why: 'Paste a UUID to see what is inside it.' };
  s = s.replace(/^urn:uuid:/i, '').replace(/^(["'])(.*)\1,?$/, '$2').replace(/^\{(.*)\}$/, '$1');
  const bad = [...s].findIndex((ch) => !/[0-9a-f-]/i.test(ch));
  if (bad >= 0) return { ok: false, why: `Character ${bad + 1} (${[...s][bad] === ' ' ? 'a space' : [...s][bad]}) is not allowed. A UUID uses only 0-9, a-f and hyphens.` };
  const hex = s.replaceAll('-', '').toLowerCase();
  if (hex.length !== 32) return { ok: false, why: `A UUID has 32 hexadecimal digits, but this has ${hex.length}.` };
  if (s.includes('-') && !/^.{8}-.{4}-.{4}-.{4}-.{12}$/.test(s)) return { ok: false, why: 'The hyphens are in the wrong places. The groups must have 8, 4, 4, 4 and 12 digits.' };
  const id = hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
  const bytes = Uint8Array.from(hex.match(/../g)!, (x) => parseInt(x, 16));
  const facts: [string, string][] = [];
  const top = bytes[8] >> 4;
  const variant = top >= 14 ? 'Reserved' : top >= 12 ? 'Microsoft (old COM GUIDs)' : top >= 8 ? 'Standard (RFC 9562)' : 'NCS (very old)';
  let version: number | null = top >= 8 && top < 12 ? bytes[6] >> 4 : null, time: number | null = null, title: string, about: string;
  if (/^0+$/.test(hex)) { version = null; title = 'Nil UUID'; about = 'All zeros. Used to mean "no value".'; }
  else if (/^f+$/.test(hex)) { version = null; title = 'Max UUID'; about = 'All ones. Used as an upper limit.'; }
  else if (version === null) { title = 'UUID with a non-standard variant'; about = 'The version digit has no standard meaning here.'; }
  else if (!ABOUT[version]) { title = `UUID with unknown version ${version}`; about = 'The format is right, but no standard defines this version.'; }
  else { title = `UUID version ${version}`; about = ABOUT[version]; }
  if (version === 7) time = parseInt(hex.slice(0, 12), 16);
  if (version === 1 || version === 6) {
    const ticks = version === 1 ? BigInt('0x' + hex.slice(13, 16) + hex.slice(8, 12) + hex.slice(0, 8)) : BigInt('0x' + hex.slice(0, 12) + hex.slice(13, 16));
    time = Number((ticks - 0x01b21dd213814000n) / 10000n); // 100 ns steps since 15 October 1582
    facts.push(['Clock sequence', String(((bytes[8] & 0x3f) << 8) | bytes[9])]);
    facts.push(['Node', hex.slice(20).match(/../g)!.join(':') + (bytes[10] & 1 ? ' (random, not a real network address)' : ' (may be a network card address)')]);
  }
  facts.unshift(['Variant', variant]);
  facts.push(['Without hyphens', hex], ['As an integer', BigInt('0x' + hex).toString()], ['Base64', btoa(String.fromCharCode(...bytes))], ['URN', 'urn:uuid:' + id]);
  return { ok: true, id, version, variant, title, about, time, facts };
}
