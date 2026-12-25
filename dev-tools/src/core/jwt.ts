// Reads JSON Web Tokens and, when given a key, checks the signature with the browser's own cryptography.
import { JsonError, explain, keyOf, kindOf, parse, NUM, OBJ, STR } from './json-parse.ts';
import { format } from './json-view.ts';
import { EncodeError, asText, fromBase64 } from './encode.ts';

export interface Part { json: string; raw: string; claims: Map<string, { text: string; number: number | null; string: string | null }> }
export interface Jwt { header: Part; payload: Part; alg: string; signed: string; signature: Uint8Array<ArrayBuffer>; notes: string[] }
export class JwtError extends Error {}

function unpack(b64: string, name: string, notes: string[]): Uint8Array {
  const odd = /[^A-Za-z0-9_-]/u.exec(b64);
  if (odd) throw new JwtError(`The ${name} has "${odd[0]}" in it. Tokens use only letters, digits, - and _.`);
  try {
    const d = fromBase64(b64);
    if (d.notes.some((n) => n.includes('unused bits'))) notes.push(`The last character of the ${name} is not the standard one. Some programs refuse such a token.`);
    return d.bytes;
  } catch (e) { throw new JwtError(`The ${name} is not valid Base64. ${(e as EncodeError).message}`); }
}
function part(b64: string, name: string, notes: string[]): Part {
  const bytes = unpack(b64, name, notes);
  const raw = asText(bytes);
  if (raw === null) throw new JwtError(`The ${name} is not text, so it cannot be read.`);
  try {
    const d = parse(raw), claims: Part['claims'] = new Map();
    if (kindOf(d, 0) !== OBJ) throw new JwtError(`The ${name} is valid JSON but not an object in { }.`);
    for (let i = 1; i < d.n; i = d.next[i]) {
      const text = raw.slice(d.start[i], d.end[i]);
      claims.set(keyOf(d, i), { text, number: kindOf(d, i) === NUM ? Number(text) : null, string: kindOf(d, i) === STR ? (JSON.parse(text) as string) : null });
    }
    return { json: [...format(d, '  ')].join(''), raw, claims };
  } catch (e) {
    if (e instanceof JsonError) throw new JwtError(`The ${name} is not valid JSON. ${explain(raw, e).title}.`);
    throw e;
  }
}
export function decodeJwt(input: string): Jwt {
  const notes: string[] = [];
  const bare = (x: string) => x.trim().replace(/^["']+|["',]+$/g, '').trim();
  let s = bare(input).replace(/^["']?authorization["']?:\s*/i, '');
  s = bare(s);
  if (/^bearer\s+/i.test(s)) { s = s.replace(/^bearer\s+/i, ''); notes.push('The word Bearer before the token was ignored.'); }
  s = bare(s);
  if (/\s/.test(s)) { s = s.replace(/\s+/g, ''); notes.push('Spaces or line breaks inside the token were ignored. A real request must not have them.'); }
  const p = s.split('.');
  if (p.length === 5) throw new JwtError('This is an encrypted token (JWE, five parts). Its content cannot be read without the private key.');
  if (p.length !== 3) throw new JwtError(`A token has three parts with dots between them, but this has ${p.length}.`);
  const header = part(p[0], 'header', notes), payload = part(p[1], 'payload', notes), signature = new Uint8Array(unpack(p[2], 'signature', notes));
  const alg = header.claims.get('alg')?.string ?? '';
  if (!alg) { const v = header.claims.get('alg'); notes.push(v ? `alg should be a name such as "RS256", but it is ${v.text.slice(0, 40)}, so the signature method is unknown.` : 'The header has no alg, so the signature method is unknown.'); }
  else if (/^none$/i.test(alg)) notes.push('alg is none: this token has no signature, so anyone could have written it.');
  return { header, payload, alg, signed: `${p[0]}.${p[1]}`, signature, notes };
}

export const CLAIMS: Record<string, string> = { iss: 'Issuer', sub: 'Subject', aud: 'Audience', exp: 'Expires', nbf: 'Not valid before', iat: 'Issued', jti: 'Token ID' };
export function timing(j: Jwt, now: number): { state: 'expired' | 'early' | 'ok' | 'none'; notes: string[] } {
  const g = (k: string) => j.payload.claims.get(k)?.number ?? null, exp = g('exp'), nbf = g('nbf'), notes: string[] = [];
  for (const k of ['exp', 'nbf', 'iat']) { const v = j.payload.claims.get(k); if (v && v.number === null) notes.push(`${k} should be a number of seconds, but it is ${v.text.slice(0, 40)}.`); else if (v && Math.abs(v.number!) > 8.64e12) notes.push(`${k} is too large to be a date.`); else if (v && Math.abs(v.number!) > 1e11) notes.push(`${k} looks like milliseconds. The standard is seconds.`); }
  return { state: exp !== null && exp * 1000 <= now ? 'expired' : nbf !== null && nbf * 1000 > now ? 'early' : exp === null ? 'none' : 'ok', notes };
}

type Params = [name: string, hash: string, curve?: string];
const ALGS: Record<string, Params> = {
  HS256: ['HMAC', 'SHA-256'], HS384: ['HMAC', 'SHA-384'], HS512: ['HMAC', 'SHA-512'], RS256: ['RSASSA-PKCS1-v1_5', 'SHA-256'], RS384: ['RSASSA-PKCS1-v1_5', 'SHA-384'], RS512: ['RSASSA-PKCS1-v1_5', 'SHA-512'],
  PS256: ['RSA-PSS', 'SHA-256'], PS384: ['RSA-PSS', 'SHA-384'], PS512: ['RSA-PSS', 'SHA-512'], ES256: ['ECDSA', 'SHA-256', 'P-256'], ES384: ['ECDSA', 'SHA-384', 'P-384'], ES512: ['ECDSA', 'SHA-512', 'P-521'], EdDSA: ['Ed25519', ''], Ed25519: ['Ed25519', ''],
};
function secretFromJwk(key: string, kid?: string | null): string | null {
  if (key.trim()[0] !== '{') return null;
  let v: any;
  try { v = JSON.parse(key); } catch { return null; }
  const all: any[] = Array.isArray(v.keys) ? v.keys.filter((x: any) => x?.kty === 'oct') : [v];
  const x = all.length === 1 ? all[0] : all.find((y) => y.kid === kid);
  if (!x && all.length > 1) throw new JwtError('This set has more than one secret, and none has the kid of the token. Paste only the one you need.');
  return x?.kty === 'oct' && typeof x.k === 'string' ? x.k : null;
}
/** True or false for a real answer. Throws JwtError when the key or method cannot be used. */
export async function verify(j: Jwt, key: string, secretIsBase64: boolean): Promise<boolean> {
  const a = Object.hasOwn(ALGS, j.alg) ? ALGS[j.alg] : null;
  if (!a) throw new JwtError(`This page cannot check the method "${j.alg.slice(0, 40)}".`);
  const [name, hash, namedCurve] = a, imp = { name, hash, namedCurve };
  let ks: CryptoKey[] = [];
  if (name === 'HMAC') {
    // A secret can also come as a JWK, where k holds it in Base64.
    const k = secretFromJwk(key, j.header.claims.get('kid')?.string);
    if (k !== null) { key = k; secretIsBase64 = true; }
    let raw: Uint8Array<ArrayBuffer>;
    try { raw = secretIsBase64 ? new Uint8Array(fromBase64(key).bytes) : new TextEncoder().encode(key); } catch (e) { throw new JwtError(`The secret is not valid Base64. ${(e as Error).message}`); }
    if (!raw.length) throw new JwtError('Type the secret.');
    ks = [await crypto.subtle.importKey('raw', raw, imp, false, ['verify'])];
  } else {
    const t = key.trim();
    if (/PRIVATE KEY/.test(t)) throw new JwtError('This is a private key. Checking needs only the public key.');
    if (/BEGIN CERTIFICATE/.test(t)) throw new JwtError('This is a certificate. Paste the public key instead (BEGIN PUBLIC KEY).');
    if (/BEGIN RSA PUBLIC KEY/.test(t)) throw new JwtError('This is the older PKCS#1 form. Convert it to one that starts with BEGIN PUBLIC KEY.');
    try {
      if (t[0] === '{') {
        const jwk = JSON.parse(t) as JsonWebKey & { keys?: (JsonWebKey & { kid?: string })[] };
        let list: JsonWebKey[] = [jwk];
        if (jwk.keys) {
          const kid = j.header.claims.get('kid')?.string, kty = name === 'ECDSA' ? 'EC' : name === 'Ed25519' ? 'OKP' : 'RSA';
          // Without a kid the token does not say which key it needs, so every key of the right kind is tried.
          list = jwk.keys.length === 1 ? jwk.keys : kid === undefined ? jwk.keys.filter((x) => x.kty === kty && (!namedCurve || x.crv === namedCurve)) : jwk.keys.filter((x) => x.kid === kid);
          if (!list.length) throw new JwtError(kid === undefined ? `None of the ${jwk.keys.length} keys in this set is of the kind ${j.alg} needs.` : `None of the ${jwk.keys.length} keys in this set has the token's kid (${kid}).`);
        }
        if (list.some((x) => x.d)) throw new JwtError('This is a private key. Checking needs only the public key.');
        // Only the public numbers are used: alg, use and key_ops may not match what we ask for.
        const got = await Promise.allSettled(list.map(({ kty, n, e, crv, x, y }) => crypto.subtle.importKey('jwk', { kty, n, e, crv, x, y }, imp, false, ['verify'])));
        ks = got.flatMap((x) => (x.status === 'fulfilled' ? [x.value] : []));
        if (!ks.length) throw new Error('no usable key');
      } else {
        const m = /-----BEGIN PUBLIC KEY-----([\s\S]+?)-----END PUBLIC KEY-----/.exec(t.replace(/\\r|\\n/g, '\n')); // \n as two characters is how .env and JSON files hold a key
        if (!m) throw new JwtError('Paste a public key that starts with BEGIN PUBLIC KEY, or a JWK in { }.');
        ks = [await crypto.subtle.importKey('spki', new Uint8Array(fromBase64(m[1]).bytes), imp, false, ['verify'])];
      }
    } catch (e) { if (e instanceof JwtError) throw e; throw new JwtError(`The browser could not read this as a public key for ${j.alg}.`); }
  }
  const how = name === 'RSA-PSS' ? { name, saltLength: Number(j.alg.slice(2)) / 8 } : { name, hash }, data = new TextEncoder().encode(j.signed);
  for (const k of ks) if (await crypto.subtle.verify(how, k, j.signature, data)) return true;
  return false;
}
