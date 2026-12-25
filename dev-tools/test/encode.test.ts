import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { EncodeError, asText, decodeUrl, encodeUrl, fromBase64, sniff, splitUrl, toBase64 } from '../src/core/encode.ts';
import { JwtError, decodeJwt, timing, verify } from '../src/core/jwt.ts';
import { TimeError, inUnit, iso, readTime } from '../src/core/epoch.ts';

test('base64 matches Node for every length and option', () => {
  for (let n = 0; n < 200; n++) { const b = randomBytes(n); assert.equal(toBase64(b), b.toString('base64')); assert.equal(toBase64(b, { url: true, pad: false }), b.toString('base64url')); for (const s of [b.toString('base64'), b.toString('base64url'), toBase64(b, { wrap: 76 })]) assert.deepEqual(Buffer.from(fromBase64(s).bytes), b); }
  const big = randomBytes(300001); assert.equal(toBase64(big), big.toString('base64')); assert.equal(toBase64(big, { wrap: 76 }).split('\n')[0].length, 76);
});
test('base64 errors and notes', () => {
  const bad = (s: string, pos: number, re: RegExp) => assert.throws(() => fromBase64(s), (e) => e instanceof EncodeError && e.pos === pos && re.test(e.message), s);
  bad('aGVs*G8=', 4, /\*/); bad('YQ==YQ==', 4, /joined/); bad('YWJjZ', 4, /cut off/); bad('data:text/plain,hi', 0, /percent/); bad('aé', 1, /é/);
  assert.match(fromBase64('YR==').notes.join(), /unused bits/); assert.equal(fromBase64('YQ==').notes.length, 0); assert.match(fromBase64('YQ=').notes.join(), /padding/); assert.match(fromBase64('-_+/').notes.join(), /mixes/);
  const d = fromBase64('data:image/png;base64,iVBORw0KGgo='); assert.equal(d.mime, 'image/png'); assert.equal(sniff(d.bytes)?.ext, 'png');
  assert.equal(asText(fromBase64('4KaX8J+YgA==').bytes), 'গ😀'); assert.equal(asText(new Uint8Array([0xff])), null); assert.equal(asText(new Uint8Array([0])), null);
});
test('url encoding round trips and keeps + and % apart', () => {
  const all = Array.from({ length: 128 }, (_, i) => String.fromCharCode(i)).join('') + 'é বাংলা 😀';
  assert.equal(decodeUrl(encodeUrl(all, 'part'), false), all); assert.equal(decodeUrl(encodeUrl(all, 'form'), true), all); assert.equal(decodeURIComponent(encodeUrl(all, 'part')), all);
  assert.equal(encodeUrl("a b&c='(1)*!", 'part'), 'a%20b%26c%3D%27%281%29%2A%21'); assert.equal(encodeUrl('https://x.y/a b?q=é&z=%41[1]#h', 'url'), 'https://x.y/a%20b?q=%C3%A9&z=%41[1]#h');
  assert.equal(encodeUrl('https://x.com/?f%5Bname%5D=a b[1]%', 'url'), 'https://x.com/?f%5Bname%5D=a%20b[1]%25');
  assert.equal(decodeUrl('a+b%2Bc', true), 'a b+c'); assert.equal(decodeUrl('a+b', false), 'a+b');
  assert.throws(() => decodeUrl('50% off', false), (e) => e instanceof EncodeError && e.pos === 2); assert.throws(() => decodeUrl('ab%E9', false), (e) => e instanceof EncodeError && e.pos === 2 && /UTF-8/.test(e.message)); assert.throws(() => encodeUrl('a\ud800b', 'part'), (e) => e instanceof EncodeError && e.pos === 1);
  assert.deepEqual(splitUrl('https://a.b/c?x=1&y=a%20b+c&x=&flag#top'), { base: 'https://a.b/c', hash: 'top', params: [['x', '1'], ['y', 'a b c'], ['x', ''], ['flag', '']] });
  assert.deepEqual(splitUrl('a=1&b=2')?.params, [['a', '1'], ['b', '2']]); assert.equal(splitUrl('hello world'), null); assert.equal(splitUrl('https://a.b/'), null);
});
const b64 = (x: unknown) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
test('jwt: reads exactly, refuses broken tokens', () => {
  const j = decodeJwt(`Bearer ${b64({ alg: 'HS256', typ: 'JWT' })}.${b64('{"id":12345678901234567890,"name":"গ","exp":100,"exp":200}')}.AAAA`);
  assert.match(j.payload.json, /12345678901234567890/); assert.equal(j.payload.claims.get('exp')!.number, 200); assert.equal(timing(j, 199000).state, 'ok'); assert.equal(timing(j, 200000).state, 'expired');
  for (const [s, re] of [['a.b', /has 2/], ['a.b.c.d.e', /encrypted/], ['!!.e30.x', /header/], [`${b64('{}')}.${b64('[1]')}.AA`, /not an object/], [`${b64('{}')}.${b64('{a:1}')}.AA`, /not valid JSON/], [`${b64('{}')}.${b64('{}')}.A`, /signature/]] as [string, RegExp][]) assert.throws(() => decodeJwt(s), (e) => e instanceof JwtError && re.test(e.message), s);
  assert.match(decodeJwt(`${b64({ alg: 'none' })}.${b64({})}.`).notes.join(), /no signature/);
});
test('jwt: odd signatures and dates are pointed out', () => {
  const t = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5';
  assert.equal(decodeJwt(t + 'c').notes.length, 0); assert.match(decodeJwt(t + 'd').notes.join(), /signature is not the standard/); assert.throws(() => decodeJwt(t + 'c='), /signature has "="/); assert.throws(() => decodeJwt(t.replace('_', '/') + 'c'), /signature has/);
  assert.match(timing(decodeJwt(`${b64({})}.${b64('{"exp":1e400}')}.`), 0).notes.join(), /too large/);
});
test('jwt: a key set works with and without kid', async () => {
  const pair = () => generateKeyPairSync('ec', { namedCurve: 'P-256' }), good = pair(), wrong = pair(), other = generateKeyPairSync('ec', { namedCurve: 'P-384' }), jwk = (k: ReturnType<typeof pair>, kid?: string) => ({ ...k.publicKey.export({ format: 'jwk' }), ...(kid ? { kid } : {}) });
  const token = (kid?: string) => { const e = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url'), s = e({ alg: 'ES256', ...(kid ? { kid } : {}) }) + '.' + e({ sub: '1' }); return decodeJwt(s + '.' + sign('sha256', Buffer.from(s), { key: good.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')); };
  const set = (...keys: unknown[]) => JSON.stringify({ keys });
  assert.equal(await verify(token(), set(jwk(other), jwk(wrong), jwk(good)), false), true); assert.equal(await verify(token(), set(jwk(other), jwk(wrong)), false), false); await assert.rejects(verify(token(), set(jwk(other), jwk(other)), false), /of the kind ES256 needs/);
  assert.equal(await verify(token('b'), set(jwk(wrong, 'a'), jwk(good, 'b')), false), true); assert.equal(await verify(token('a'), set(jwk(wrong, 'a'), jwk(good, 'b')), false), false); await assert.rejects(verify(token('c'), set(jwk(wrong, 'a'), jwk(good, 'b')), false), /kid \(c\)/);
});
test('jwt: copied with quotes, and a key from a .env file', async () => {
  const t = 'eyJhbGciOiJIUzI1NiJ9.e30.AAAA'; for (const x of [`"Bearer ${t}"`, `'Authorization: Bearer ${t}'`, `"Authorization": "Bearer ${t}"`, `Authorization: "${t}"`, `bearer ${t}`]) assert.equal(decodeJwt(x).alg, 'HS256', x);
  const k = generateKeyPairSync('ed25519'), e = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url'), s = e({ alg: 'EdDSA' }) + '.e30'; assert.equal(await verify(decodeJwt(s + '.' + sign(null, Buffer.from(s), k.privateKey).toString('base64url')), (k.publicKey.export({ type: 'spki', format: 'pem' }) as string).replaceAll('\n', '\\n'), false), true);
});
test('jwt: signatures from Node verify, changed ones do not', async () => {
  const make = (alg: string, f: (d: Buffer) => Buffer, extra = {}) => { const s = `${b64({ alg, ...extra })}.${b64({ sub: '1' })}`; return s + '.' + f(Buffer.from(s)).toString('base64url'); };
  const both = async (t: string, key: string, b = false) => { assert.equal(await verify(decodeJwt(t), key, b), true); const p = t.split('.'); assert.equal(await verify(decodeJwt([p[0], b64({ sub: '2' }), p[2]].join('.')), key, b), false); };
  for (const n of ['256', '384', '512']) await both(make('HS' + n, (d) => createHmac('sha' + n, 'secret').update(d).digest()), 'secret');
  await both(make('HS256', (d) => createHmac('sha256', 'secret').update(d).digest()), Buffer.from('secret').toString('base64'), true);
  const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 }), pem = rsa.publicKey.export({ type: 'spki', format: 'pem' }) as string;
  await both(make('RS256', (d) => sign('sha256', d, rsa.privateKey)), pem); await both(make('PS384', (d) => sign('sha384', d, { key: rsa.privateKey, padding: 6, saltLength: 48 })), pem);
  await both(make('RS256', (d) => sign('sha256', d, rsa.privateKey), { kid: 'k2' }), JSON.stringify({ keys: [{ kid: 'k1', kty: 'RSA' }, { kid: 'k2', use: 'sig', alg: 'RS256', ...rsa.publicKey.export({ format: 'jwk' }) }] }));
  for (const [alg, c, h] of [['ES256', 'P-256', 'sha256'], ['ES384', 'P-384', 'sha384'], ['ES512', 'P-521', 'sha512']]) { const k = generateKeyPairSync('ec', { namedCurve: c }); await both(make(alg, (d) => sign(h, d, { key: k.privateKey, dsaEncoding: 'ieee-p1363' })), JSON.stringify(k.publicKey.export({ format: 'jwk' }))); }
  const ed = generateKeyPairSync('ed25519'); await both(make('EdDSA', (d) => sign(null, d, ed.privateKey)), ed.publicKey.export({ type: 'spki', format: 'pem' }) as string);
  await assert.rejects(verify(decodeJwt(make('RS256', (d) => sign('sha256', d, rsa.privateKey))), rsa.privateKey.export({ type: 'pkcs8', format: 'pem' }) as string, false), /private key/);
  await assert.rejects(verify(decodeJwt(make('toString', () => Buffer.alloc(4))), 'x', false), /cannot check/); await assert.rejects(verify(decodeJwt(make('RS256', () => Buffer.alloc(4))), 'secret', false), /BEGIN PUBLIC KEY/);
});
test('time: units, exact nanoseconds, zones, clock changes', () => {
  const r = (s: string, tz = 'UTC', u: 'auto' | 's' | 'ms' = 'auto') => readTime(s, tz, u), i = (s: string, tz = 'UTC') => iso(r(s, tz).ns, tz);
  assert.equal(i('1700000000'), '2023-11-14T22:13:20Z'); assert.equal(i('1700000000123'), '2023-11-14T22:13:20.123Z'); assert.equal(i('1700000000123456789'), '2023-11-14T22:13:20.123456789Z'); assert.equal(i('1700000000.5'), '2023-11-14T22:13:20.500Z');
  assert.equal(i('-1'), '1969-12-31T23:59:59Z'); assert.equal(i('-0.5'), '1969-12-31T23:59:59.500Z'); assert.equal(inUnit(r('-0.5').ns, 's'), '-1'); assert.equal(i('0'), '1970-01-01T00:00:00Z'); assert.equal(i('1,700,000,000'), '2023-11-14T22:13:20Z');
  assert.equal(inUnit(r('2026-12-25 09:30', 'Asia/Dhaka').ns, 's'), String(Date.parse('2026-12-25T03:30Z') / 1000)); assert.equal(i('2026-12-25T09:30:00.25+05:30'), '2026-12-25T04:00:00.250Z'); assert.equal(i('2026-12-25'), '2026-12-25T00:00:00Z');
  assert.equal(iso(r('1700000000').ns, 'Asia/Kathmandu'), '2023-11-15T03:58:20+05:45'); assert.equal(iso(r('1700000000').ns, 'America/New_York'), '2023-11-14T17:13:20-05:00');
  assert.throws(() => r('2027-03-14 02:30', 'America/New_York'), TimeError); assert.match(r('2027-11-07 01:30', 'America/New_York').notes.join(), /twice/);
  for (const s of ['2026-02-30', '2026-13-01', '2026-01-01 24:00', '2016-12-31 23:59:60Z', 'soon', '99999999999999999999999']) assert.throws(() => r(s), TimeError, s);
  assert.throws(() => r('2026-12-25T09:30+99:99'), TimeError); assert.match(r('2026-12-25T09:30:00.1234567891Z').notes.join(), /dropped/); assert.match(iso(r('-60000000000').ns, 'Asia/Dhaka'), /^0068-/);
  assert.throws(() => r('8640000000000', 'Asia/Dhaka', 's'), TimeError);
  assert.match(r('20261225').notes.join(), /2026-12-25/); assert.equal(r('1700000000', 'UTC', 'ms').unit, 'ms');
});
test('jwt: a secret as a JWK, a wrong kind of alg, a token inside a token', async () => {
  const s = `${b64({ alg: 'HS256', kid: 'b' })}.${b64({ sub: '1' })}`, t = decodeJwt(s + '.' + createHmac('sha256', 'secret').update(s).digest('base64url')), jwk = (x: string, kid?: string) => ({ kty: 'oct', k: Buffer.from(x).toString('base64url'), kid });
  for (const k of [jwk('secret'), { keys: [jwk('secret')] }, { keys: [jwk('other', 'a'), jwk('secret', 'b')] }]) for (const b of [true, false]) assert.equal(await verify(t, JSON.stringify(k), b), true);
  assert.equal(await verify(t, JSON.stringify(jwk('other')), false), false); await assert.rejects(verify(t, JSON.stringify({ keys: [jwk('x', 'x'), jwk('y', 'y')] }), false), /more than one secret/); assert.equal(await verify(t, '{"a":1}', false), false);
  assert.match(decodeJwt(`${b64({ alg: 5 })}.${b64({})}.AA`).notes[0], /but it is 5/); assert.throws(() => decodeJwt(`${b64({ alg: 'HS256' })}.${Buffer.from('eyJhbGciOi').toString('base64url')}.AA`), /eyJhbGciOi/);
});
