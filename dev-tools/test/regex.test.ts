import assert from 'node:assert/strict';
import { test } from 'node:test';
import { find, groupNames, hints, lineRows, listRows, literal, place, replace, unescape } from '../src/core/regex.ts';

test('finds what matchAll finds, on random patterns and texts', () => {
  let x = 11; const R = (n: number) => (x = (x * 1103515245 + 12345) % 2147483648, Math.floor(x / 65536) % n), pick = <T>(a: T[]) => a[R(a.length)];
  const bits = ['a', 'b', '.', '\\n', '^', '$', '\\b', '(a)', '(?<n>b)', '(?:a|b)', '[^a]', 'a*', 'b?', '(a|)', '(?=b)', '(?<=a)', '😀', '\\s', '(b)+'], chars = ['a', 'b', '\n', ' ', '😀', 'ab', 'é'];
  let some = 0;
  for (let k = 0; k < 20000; k++) {
    let p = Array.from({ length: 1 + R(4) }, () => pick(bits)).join(''); if (p.split('(?<n>').length > 2) p = p.replace('(?<n>', '(');
    const t = Array.from({ length: R(12) }, () => pick(chars)).join(''), flags = pick(['', 'i', 'm', 's', 'u', 'v', 'mu', 'ims']), f = find(p, flags, t, true), want = [...t.matchAll(new RegExp(p, flags + 'g'))];
    assert.deepEqual(Array.from({ length: f.count }, (_, i) => [f.start[i], f.end[i]]), want.map((m) => [m.index, m.index + m[0].length]), `${p} ${flags} ${JSON.stringify(t)}`);
    const per = f.groups.length + 1, rows = listRows(f, 0, f.count * per);
    assert.deepEqual(rows.map((r) => r.value), want.flatMap((m) => [...m].map((v) => v ?? null)));
    // Put together again, the marked parts of the lines are the matches (without their line breaks).
    const parts: string[] = want.map(() => ''); for (const l of lineRows(f, 0, f.lines.length)) for (const [s, e, i] of l.marks) parts[i] += l.text.slice(s, e);
    assert.deepEqual(parts, want.map((m) => m[0].replaceAll('\n', '')), `${p} ${flags} ${JSON.stringify(t)}`); some += want.length;
  }
  assert.ok(some > 10000);
});
test('group names, places, first match only', () => {
  assert.deepEqual(groupNames('(a)(?<y>\\d)(?:x)(?=y)(?<!z)(?<=q)[(](\\()'), [null, 'y', null]);
  const f = find('b(c)?', '', 'ab\nabc\n', true); assert.equal(f.count, 2); assert.deepEqual(place(f, f.start[1]), { line: 2, col: 2 }); assert.equal(f.lines.length, 3);
  assert.deepEqual(listRows(f, 0, 4).map((r) => [r.match, r.group, r.value]), [[0, 0, 'b'], [0, 1, null], [1, 0, 'bc'], [1, 1, 'c']]);
  assert.equal(find('b', '', 'bbb', false).count, 1);
  assert.deepEqual(lineRows(find('x', '', 'a'.repeat(3000) + 'x', true), 0, 1)[0].cut, 1001);
});
test('reads a pattern copied from code', () => {
  assert.deepEqual(literal(' /a\\/b[/]/gi '), { pattern: 'a\\/b[/]', flags: 'gi' }); for (const s of ['abc', '/a/b/', '/a/gg', '/a/uv', '/usr/bin/x', '//']) assert.equal(literal(s), null, s);
});
test('replacing', () => {
  assert.equal(replace('(\\w)(\\d)', '', 'a1 b2', true, '$2$1'), '1a 2b'); assert.equal(replace('a', '', 'aa', false, 'x'), 'xa'); assert.equal(replace(', ', '', 'a, b', true, '\\n'), 'a\nb'); assert.equal(unescape('\\\\n\\t\\d'), '\\n\t\\d');
});
test('syntax from other languages gets a note, normal patterns get none', () => {
  const one = ['(?P<a>x)', '(?i)abc', '^(?i)abc', 'a(?i)b', '(?i-s)abc', '\\Astart', 'end\\Z', '\\[\\A[x]', '(?>a)', 'a++', 'a{2}+', '[[:alpha:]]', '[[:^alpha:]]', '\\p{L}', '[\\p{L}\\p{N}_-]+', '\\x{41}', '[\\x{41}-\\x{5A}]', '\\[(?P<ts>[^\\]]+)\\]', '\\h+', 'a\\Kb', '\\R', '\\Q.\\E', '\\G\\d', '[a-z&&[^aeiou]]', '\\pL', '\\u{41}', '(a)\\g{1}', '(?#note)a', '(?|a|b)', "(?'n'a)", '(a)(?(1)b|c)', '(?R)', '(?P>n)', '(?1)'];
  for (const p of one) assert.equal(hints(p).length, 1, p + ' ' + hints(p).join('|'));
  for (const p of ['(?<a>x)+', 'a+?', '\\\\A', '[+*]+', '\\++', '\\w+@\\w+', '[A-Z]', '(?:a)', 'a{2}', '\\}+', '\\+\\+', '\\{[^}]+}+', '{{\\w+}}+', '(?i:a)', '(?=a)(?!b)(?<=c)(?<!d)', '[[]', '[a&&b]', '\\\\h', '[(?P<]', '\\u0041\\x41\\cA\\0']) assert.deepEqual(hints(p), [], p);
  for (const [p, f] of [['\\p{L}+', 'u'], ['\\p{Lu}\\p{Ll}+', 'v'], ['\\u{1F600}+', 'u'], ['[a-z&&[^aeiou]]+', 'v'], ['[\\p{L}--[a-z]]', 'v']]) assert.deepEqual(hints(p, f), [], p);
});
test('a match far along a long line can be shown', () => {
  const f = find('x', '', 'a'.repeat(9000) + 'x' + 'b'.repeat(9000), true), [l] = lineRows(f, 0, 1, 0); assert.equal(l.skip, 8800); assert.equal(l.text.slice(...(l.marks[0].slice(0, 2) as [number, number])), 'x'); assert.equal(l.skip + l.text.length + l.cut, 18001);
});
test('a million matches', () => {
  const t = performance.now(), f = find('a', '', 'a'.repeat(1_000_500), true); assert.equal(f.count, 1_000_000); assert.equal(f.more, true); console.log(`1,000,000 matches ${Math.round(performance.now() - t)} ms`);
});
test('a match that is only a line break is marked at the end of its line', () => {
  const f = find('\\n', '', 'a\nb\n\nc', true); assert.deepEqual(lineRows(f, 0, f.lines.length).map((l) => l.marks), [[[1, 1, 0]], [[1, 1, 1]], [[0, 0, 2]], []]);
  const g = find('a\\n', '', 'a\nb', true); assert.deepEqual(lineRows(g, 0, 2).map((l) => l.marks), [[[0, 1, 0]], []]);
});
