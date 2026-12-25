import test from 'node:test';
import assert from 'node:assert/strict';
import { JsonError, changedByJs, explain, inspect, keyOf, looksLikeLines, parse } from '../src/core/json-parse.ts';
import { View, format, formattedLength, pathOf, sortKeys } from '../src/core/json-view.ts';

const fmt = (s: string, indent = '  ') => [...format(parse(s), indent)].join('');
const err = (s: string) => { try { parse(s); } catch (e) { assert.ok(e instanceof JsonError, String(e)); return explain(s, e); } throw new Error('should fail: ' + s); };
const samples = ['0', '-0', '"x"', 'null', '[]', '{}', ' [ ] ', '[[],{},[{}]]', '{"a":[1,2,{"b":null}],"c":{},"d":"é😀\\u00e9\\n"}', '[1,[2,[3]],4]', '{"a":{"b":{"c":1}},"d":2}'];

test('formatting matches JSON.stringify wherever JSON.stringify is lossless', () => {
  for (const s of samples.filter((x) => x !== '-0' && !x.includes('\\'))) for (const ind of ['  ', '    ', '\t', '']) assert.equal(fmt(s, ind), JSON.stringify(JSON.parse(s), null, ind), s);
});
test('formattedLength is exact', () => { for (const s of samples) for (const k of [1, 2, 4]) assert.equal(formattedLength(parse(s), k), fmt(s, ' '.repeat(k)).length, s); });
test('numbers, escapes, duplicate keys and order are never changed', () => {
  const s = '{"id":12345678901234567890,"b":1.0,"a":1e400,"b":1.10E+2,"u":"\\u00E9\\/","z":-0,"10":1,"2":1}';
  assert.equal(fmt(s, ''), s);
  assert.equal(fmt(fmt(s), ''), s);
});
test('accepts and rejects the same inputs as JSON.parse (random mutations)', () => {
  let seed = 7; const rnd = (n: number) => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) % n;
  const chars = '{}[]",:\\ \n\t0123456789.-+eEtruefalsn/\'u';
  for (let k = 0; k < 60000; k++) {
    let s = samples[rnd(samples.length)];
    for (let m = rnd(3) + 1; m--;) { const p = rnd(s.length + 1); s = s.slice(0, p) + (rnd(2) ? chars[rnd(chars.length)] : '') + s.slice(p + rnd(2)); }
    let good = true, mine = true;
    try { JSON.parse(s); } catch { good = false; }
    try { parse(s); } catch (e) { assert.ok(e instanceof JsonError, s); explain(s, e); mine = false; }
    assert.equal(mine, good, JSON.stringify(s));
    if (good) assert.deepEqual(JSON.parse(fmt(s)), JSON.parse(s));
  }
});
test('error positions and explanations', () => {
  const cases: [string, number, number, RegExp][] = [
    ['{"a":1,}', 1, 7, /Extra comma/], ['[1,2,]', 1, 5, /Extra comma/], ['{\n  "a": 1\n  "b": 2\n}', 3, 3, /Missing comma/],
    ["{'a':1}", 1, 2, /Single quote/], ['{a:1}', 1, 2, /key a needs quotes/], ['[True]', 1, 2, /True is not/], ['[None]', 1, 2, /None is not/],
    ['[NaN]', 1, 2, /NaN/], ['[-Infinity]', 1, 2, /-Infinity/], ['[01]', 1, 2, /number/], ['[1.]', 1, 2, /number/], ['[.5]', 1, 2, /number/], ['[+1]', 1, 2, /number/],
    ['[0x1f]', 1, 2, /number/], ['[1n]', 1, 2, /number/], ['{"a" 1}', 1, 6, /colon/], ['{"a":}', 1, 6, /Missing value/], ['[1 2]', 1, 4, /Missing comma/],
    ['[1,,2]', 1, 4, /Comma with nothing/], ['{"a":[1}', 1, 8, /Wrong closing/], [']', 1, 1, /without an opening/], ['{"a":1', 1, 7, /ends too early/],
    ['["abc', 1, 2, /closing quote/], ['["ab\nc"]', 1, 5, /Line break/], ['["a\tb"]', 1, 4, /Tab/], ['["C:\\dir"]', 1, 5, /\\d is not/], ['["\\u12"]', 1, 3, /Incomplete/],
    ['[1] // x', 1, 5, /Extra content/], ['[1, // x\n2]', 1, 5, /Comments/], ['{"a":1}\n{"a":2}', 2, 1, /Extra content/], ['[\u00a01]', 1, 2, /U\+00A0/],
    ['{\u201ca\u201d:1}', 1, 2, /Curly/], ['', 1, 1, /no JSON/], ['["😀",x]', 1, 6, /x is not/], ['\r\n\r\n[x]', 3, 2, /x is not/],
  ];
  for (const [s, line, col, re] of cases) { const e = err(s); assert.deepEqual([e.line, e.col], [line, col], JSON.stringify(s) + ' ' + e.title); assert.match(e.title, re); assert.ok(e.help); }
  assert.match(err('{"a":1}\n{"a":2}').help, /JSON Lines/);
});
test('notices: numbers JavaScript would change', () => {
  assert.equal(changedByJs('9007199254740993'), '9007199254740992');
  assert.equal(changedByJs('1152921504606846976'), '1152921504606847000');
  assert.equal(changedByJs('1e400'), 'Infinity');
  assert.equal(changedByJs('1e-400'), '0');
  assert.equal(changedByJs('0.1000000000000000055511151231257827'), '0.1');
  for (const ok of ['1.0', '1e3', '1000000000000000000000', '9007199254740992', '0.30000000000000004', '1.500000000000000000', '0e999', '-0.0']) assert.equal(changedByJs(ok), null, ok);
});
test('notices: duplicate keys, also when one is escaped and in large objects', () => {
  assert.equal(inspect(parse('{"a":1,"\\u0061":2,"b":{"a":1}}')).dupTotal, 1);
  assert.equal(inspect(parse('{"Aa":1,"BB":2}')).dupTotal, 0); // same hash, different keys
  const big = '{' + Array.from({ length: 50 }, (_, i) => `"k${i % 49}":1`).join() + '}';
  assert.equal(inspect(parse(big)).dupTotal, 1);
});
test('deep nesting does not overflow the stack', () => {
  const n = 200000, s = '['.repeat(n) + ']'.repeat(n), d = parse(s);
  assert.equal(d.maxDepth, n);
  assert.equal([...format(d, '')].join(''), s);
  assert.ok(formattedLength(d, 2) > 1e10);
});
test('view rows equal the formatted lines, with right line numbers, folded or not', () => {
  for (const s of samples) {
    const d = parse(s), v = new View(d, []), lines = fmt(s).split('\n');
    const draw = (r: number) => { const x = v.row(r), b = x.kind === 1 ? '{}' : '[]'; return '  '.repeat(x.depth) + (x.key ? x.key + ': ' : '') + (x.close ? b[1] : x.kind > 2 ? x.value : x.count ? b[0] : b) + (x.comma && (x.close || !(x.kind <= 2 && x.count)) ? ',' : ''); };
    assert.equal(v.size, lines.length, s);
    for (let r = 0; r < v.size; r++) { assert.equal(draw(r), lines[r]); assert.equal(v.row(r).line, r + 1); }
  }
  const v = new View(parse('{"a":[1,2],"b":[3],"c":4}'), []);
  v.toggle(1);
  assert.deepEqual(Array.from({ length: v.size }, (_, r) => v.row(r).line), [1, 2, 6, 7, 8, 9, 10]);
  v.setMode('tree'); assert.equal(v.size, 5);
  v.expand(1); assert.equal(v.size, 4);
  assert.equal(v.reveal(2), 2);
});
test('search finds keys and values, decoded, and ignores punctuation', () => {
  const v = new View(parse('{"Name":"caf\\u00e9","n":"x\\ny","list":[12,123,"name"],"😀":true}'), []);
  assert.equal(v.search('name'), 2); assert.equal(v.search('name', true), 1); assert.equal(v.search('café'), 1);
  assert.equal(v.search('12'), 2); assert.equal(v.search('{'), 0); assert.equal(v.search('":'), 0); assert.equal(v.search('😀'), 1); assert.equal(v.search('u00e9'), 0); assert.equal(v.search(''), 0);
});
test('paths', () => {
  const d = parse(`{"a":[{"x y":1,"it's":2,"p/q~r":3}]}`), id = (k: string) => { for (let i = 0; i < d.n; i++) if (d.keyEnd[i] && keyOf(d, i) === k) return i; return -1; };
  assert.equal(pathOf(d, id('x y'), 'jsonpath'), "$.a[0]['x y']"); assert.equal(pathOf(d, id("it's"), 'jsonpath'), "$.a[0]['it\\'s']");
  assert.equal(pathOf(d, id('p/q~r'), 'pointer'), '/a/0/p~1q~0r'); assert.equal(pathOf(d, id('x y'), 'jq'), '.a[0]["x y"]');
  assert.equal(pathOf(d, 0, 'jsonpath'), '$'); assert.equal(pathOf(d, 0, 'jq'), '.'); assert.equal(pathOf(d, 0, 'pointer'), '');
});
test('sorting keys keeps every value, repeated keys and list order', () => {
  assert.equal(sortKeys(parse('{"b":1.0,"a":[3,1,{"z":1,"y":{}}],"b":2,"\\u0061a":12345678901234567890,"A":[]}')), '{"A":[],"a":[3,1,{"y":{},"z":1}],"\\u0061a":12345678901234567890,"b":1.0,"b":2}');
  for (const s of samples) if (!s.includes('\\')) assert.deepEqual(JSON.parse(sortKeys(parse(s))), JSON.parse(s));
  const deep = '['.repeat(50000) + ']'.repeat(50000); assert.equal(sortKeys(parse(deep)), deep);
});
test('JSON Lines: reads lines as a list and points errors into the original text', () => {
  const out = (s: string) => [...format(parse(s, true), '')].join('');
  assert.equal(out('{"a":1}\n{"a":2}\n'), '[{"a":1},{"a":2}]'); assert.equal(out('\n1\r\n\r\n\n"x"\r\n  [2]  \n\n'), '[1,"x",[2]]'); assert.equal(out('\ufeff1\n2'), '[1,2]');
  const at = (s: string) => { try { parse(s, true); } catch (e) { const x = explain(s, e as JsonError); return [x.line, x.col, x.title]; } return []; };
  assert.deepEqual(at('{"a":1}\n{"a":x}').slice(0, 2), [2, 6]); assert.deepEqual(at('1\n\n[1,]\n3').slice(0, 2), [3, 3]);
  const like = (s: string) => { try { parse(s); } catch (e) { return looksLikeLines(s, e as JsonError); } return null; };
  assert.equal(like('{"a":1}\n{"a":2}'), true); assert.equal(like('{\n"a":1}\n{"a":2}'), true);
  assert.equal(out('[]\n{}\n[1]'), '[[],{},[1]]'); assert.deepEqual(at('{"a":1}\n{"m":"hello\nworld"}').slice(0, 2), [2, 12]); assert.deepEqual(at('[1\n2]').slice(0, 2), [2, 1]); assert.deepEqual(at('1,2\n3').slice(0, 2), [1, 2]); assert.deepEqual(at('1 2').slice(0, 2), [1, 3]); assert.deepEqual(at('1\n]').slice(0, 2), [2, 1]); assert.equal(at(' \n ')[2], 'There is no JSON here yet');
  const v = new View(parse('{"a":1}\n[2]', true), []); assert.equal(v.size, 8); assert.equal(formattedLength(v.d, 2), [...format(v.d, '  ')].join('').length); assert.equal(pathOf(v.d, 2, 'jsonpath'), '$[0].a'); assert.equal(like('{"a":1} {"a":2}'), false);
});
test('invisible characters are named wherever they stand', () => {
  for (const ch of ['\u200b', '\u3000', '\ufeff', '\u202a', '\u2028', '\u00ad', '\u00a0', '\u2066', '\u0085']) for (const s of ['["a"#,2]', '{"a":"b"#}', '[1#]', '[true#]', '{"a"#:1}', '[#1]', '{#"a":1}', '[1]#']) {
    let e: any; try { parse(s.replace('#', ch)); } catch (x) { e = x; }
    if (s === '[1]#') assert.ok(e); else assert.deepEqual([e?.code, e?.pos], ['space', s.indexOf('#')], `${ch.charCodeAt(0).toString(16)} ${s}`);
  }
  assert.throws(() => parse('{é:1}'), (e: any) => e.code === 'unquoted' && e.info === 'é');
});
test('a missing comma belongs after the whole value, and a stray } in JSON Lines is called that', () => {
  for (const [s, ref] of [['{"a":{"x":1}\n"b":2}', 12], ['[{"a":1} {"b":2}]', 8], ['[[1,2]\n[3]]', 6], ['[1 2]', 2]] as const) assert.throws(() => parse(s), (e: any) => e.code === 'missing-comma' && e.ref === ref, s);
  assert.throws(() => parse('{"a":1}\n}', true), (e: any) => e.code === 'stray-close'); assert.throws(() => parse('{"a":1}\n{"b":[1}', true), (e: any) => e.code === 'mismatch');
});
test('a long number with many zeros inside is quick', () => { const t = performance.now(); assert.equal(changedByJs('1' + '0'.repeat(80000) + '1'), 'Infinity'); assert.equal(changedByJs('1' + '0'.repeat(20)), null); assert.ok(performance.now() - t < 1000); });
