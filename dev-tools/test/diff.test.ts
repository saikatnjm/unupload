import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compare, diffIds, fold, patch, wordMarks } from '../src/core/diff.ts';

const plain = { ignoreCase: false, ignoreSpace: false };
let seed = 11; const rnd = (n: number) => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) % n;
const lcs = (a: Int32Array, b: Int32Array) => { let p = new Int32Array(b.length + 1); for (const x of a) { const c = new Int32Array(b.length + 1); b.forEach((y, j) => { c[j + 1] = x === y ? p[j] + 1 : Math.max(p[j + 1], c[j]); }); p = c; } return p[b.length]; };
test('kept items match on both sides, and the result is the shortest possible (random)', () => {
  for (let k = 0; k < 6000; k++) {
    const make = () => Int32Array.from({ length: rnd(14) }, () => rnd(4)), a = make(), b = make(), [da, db] = diffIds(a, b);
    const ka = a.filter((_, i) => !da[i]), kb = b.filter((_, i) => !db[i]); assert.deepEqual(ka, kb); assert.equal(ka.length, lcs(a, b), `${a} | ${b}`);
  }
});
test('with a tiny work limit the result is still correct', () => {
  for (let k = 0; k < 3000; k++) { const make = () => Int32Array.from({ length: rnd(60) }, () => rnd(5)), a = make(), b = make(), [da, db] = diffIds(a, b, 1 + rnd(4)); assert.deepEqual(a.filter((_, i) => !da[i]), b.filter((_, i) => !db[i])); }
});
test('large inputs finish quickly', () => {
  const line = (i: number) => `line ${i % 700} value ${i % 13}`, a = Array.from({ length: 60000 }, (_, i) => line(i)), b = a.filter((_, i) => i % 97).map((s, i) => (i % 501 ? s : s + '!'));
  let t = performance.now(); const d = compare(a.join('\n'), b.join('\n'), plain); assert.ok(d.removed >= d.added); const one = performance.now() - t;
  t = performance.now(); compare(Array.from({ length: 150000 }, () => String(rnd(500))).join('\n'), Array.from({ length: 150000 }, () => String(rnd(500))).join('\n'), plain); const two = performance.now() - t;
  console.log(`60,000 lines ${Math.round(one)} ms, 150,000 shuffled lines ${Math.round(two)} ms`); assert.ok(one < 5000 && two < 15000);
});
test('options and word marks', () => {
  assert.equal(compare('A  b', 'a b ', { ignoreCase: true, ignoreSpace: true }).added, 0); assert.equal(compare('a\r\nb', 'a\nb\n', plain).added, 0); assert.equal(compare('', 'x', plain).added, 1); assert.equal(compare('', '', plain).rows.length, 0);
  assert.deepEqual(wordMarks('total is 10 usd', 'total is 12 usd'), [[[9, 11]], [[9, 11]]]); assert.deepEqual(wordMarks('abc', 'xyz'), [[], []]);
});
test('patches apply with the patch program, and folding hides only unchanged lines', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kb-diff-'));
  for (let k = 0; k < 160; k++) {
    const a = Array.from({ length: 1 + rnd(k % 2 ? 40 : 4) }, () => 'l' + rnd(k % 2 ? 30 : 3)), b = a.flatMap((x) => [[x], [x], [x], [x], [x], [], [x + '~'], ['new', x]][rnd(8)]); if (!b.length) b.push('z');
    const ea = rnd(2) ? '\n' : '', eb = rnd(2) ? '\n' : '', d = compare(a.join('\n') + ea, b.join('\n') + eb, plain), p = patch(d, 3, 'left'), f = fold(d.rows, 3, new Set());
    assert.equal(f.reduce((s, r) => s + (r.kind === '…' ? r.hidden : 1), 0), d.rows.length); assert.deepEqual(f.filter((r) => r.kind === '+' || r.kind === '-').length, d.added + d.removed);
    for (const r of f) if (r.kind === '…') assert.ok(fold(d.rows, 3, new Set([r.a])).length > f.length);
    if (!p) continue;
    writeFileSync(join(dir, 'a'), a.join('\n') + ea); writeFileSync(join(dir, 'p'), p); execFileSync('patch', ['-s', '-F0', join(dir, 'a'), join(dir, 'p')]); assert.equal(readFileSync(join(dir, 'a'), 'utf8'), b.join('\n') + eb);
    if (k % 2) continue;
    writeFileSync(join(dir, 'left'), a.join('\n') + ea); execFileSync('git', ['apply', 'q'], { cwd: (writeFileSync(join(dir, 'q'), p), dir), env: { ...process.env, GIT_CEILING_DIRECTORIES: tmpdir() } }); assert.equal(readFileSync(join(dir, 'left'), 'utf8'), b.join('\n') + eb, 'git apply');
  }
  rmSync(dir, { recursive: true });
});
test('a patch made while ignoring case keeps the lines of the first text', () => {
  assert.match(patch(compare('A\nb\n', 'a\nc\n', { ignoreCase: true, ignoreSpace: false })), /\n A\n-b\n\+c\n$/);
  assert.match(patch(compare('x', 'x\ny\n', plain)), /-x\n\\ No newline at end of file\n\+x\n\+y\n$/); assert.equal(patch(compare('a\n', 'a\n', plain)), '');
});
test('many changed long lines stay quick', () => {
  const long = (s: number) => Array.from({ length: 380 }, (_, i) => (i * 7 + s) % 97 + 'w').join(' '), a = Array.from({ length: 1000 }, (_, i) => long(i)), b = a.map((s, i) => long(i * 3 + 5) + s.slice(0, 900));
  const t = performance.now(); compare(a.join('\n'), b.join('\n'), plain); const ms = performance.now() - t; console.log(`1,000 long changed lines ${Math.round(ms)} ms`); assert.ok(ms < 6000);
});
test('a comma gained at the end of a JSON line is not a change', () => {
  const d = compare('[\n  "a"\n]', '[\n  "a",\n  "b,"\n]', { ...plain, ignoreComma: true }); assert.deepEqual([d.removed, d.added], [0, 1]); assert.equal(compare('"a,"', '"a"', { ...plain, ignoreComma: true }).removed, 1);
});
