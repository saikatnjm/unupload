import assert from 'node:assert/strict';
import { test } from 'node:test';

let last: any;
(globalThis as any).self = { postMessage: (m: unknown) => { last = m; } };
const ready = import('../src/client/diff.worker.ts');
const load = async (left: string, right: string) => { await ready; await (globalThis as any).self.onmessage({ data: { id: 1, op: 'load', arg: { left, right, json: true, ignoreCase: false, ignoreSpace: false } } }); return last.result; };
test('JSON mode: escapes, key order and spacing are not differences, values are', async () => {
  for (const [a, b] of [['{"a":"caf\\u00e9","u":"http:\\/\\/x"}', '{"u":"http://x","a":"café"}'], ['{"\\u0061":1}', '{"a":1}'], ['["\\\\n","\\ud83d\\ude00"]', '["\\\\n","😀"]']]) { const r = await load(a, b); assert.equal(r.added + r.removed, 0, a); }
  for (const [a, b] of [['["\\n"]', '["\\\\n"]'], ['[1.0]', '[1]'], ['["a"]', '["A"]'], ['[9007199254740993]', '[9007199254740992]']]) { const r = await load(a, b); assert.ok(r.added && r.removed, a); }
  const r = await load('{"x":"\\u00e9","a":1,}', '{}'); assert.equal(r.side, 'left'); assert.equal(r.error.pos >= 18, true);
});
test('JSON mode: keys that count as the same are compared with each other, long escaped texts work', async () => {
  const go = async (left: string, right: string, o: object) => { await ready; await (globalThis as any).self.onmessage({ data: { id: 1, op: 'load', arg: { left, right, json: true, ignoreCase: false, ignoreSpace: false, ...o } } }); return last.result; };
  for (const [a, b, o] of [['{"Name":1,"age":2}', '{"name":1,"age":2}', { ignoreCase: true }], ['{"a  b":1,"a a":2}', '{"a b":1,"a a":2}', { ignoreSpace: true }], ['{"A":1,"a":2}', '{"a":2,"A":1}', { ignoreCase: true }]] as const) { const r = await go(a, b, o); assert.equal(r.added + r.removed, 0, a); assert.ok(a.includes('"A"') || (await go(a, b, {})).added); }
  const long = `{"f":"\\n${'a'.repeat(15e6)}","q":"\\\\"}`, r = await go(long, long, {}); assert.equal(r.added, 0);
});
