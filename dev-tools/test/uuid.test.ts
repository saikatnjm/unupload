import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectUuid, render, v4, v7 } from '../src/core/uuid.ts';

const good = (s: string) => { const r = inspectUuid(s); assert.ok(r.ok, s); return r; };
test('v4: right shape, 200,000 with no repeats', () => {
  const ids = v4(200000), re = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  assert.ok(ids.every((x) => re.test(x))); assert.equal(new Set(ids).size, ids.length);
});
test('v7: right shape, unique, always increasing, right time', () => {
  const t = Date.now(), ids = v7(200000), re = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  assert.ok(ids.every((x) => re.test(x))); for (let i = 1; i < ids.length; i++) assert.ok(ids[i] > ids[i - 1]);
  const at = good(ids[0]).time!; assert.ok(at >= t && at <= Date.now());
  const frozen = v7(50000, () => 1); for (let i = 1; i < frozen.length; i++) assert.ok(frozen[i] > frozen[i - 1]); // a clock that goes backwards
});
test('inspector: RFC 9562 example values', () => {
  assert.equal(good('017F22E2-79B0-7CC3-98C4-DC0C0C07398F').time, Date.parse('2022-02-22T19:22:22Z'));
  assert.equal(good('C232AB00-9414-11EC-B3C8-9F6BDECED846').time, Date.parse('2022-02-22T19:22:22Z'));
  assert.equal(good('1EC9414C-232A-6B00-B3C8-9F6BDECED846').time, Date.parse('2022-02-22T19:22:22Z'));
  assert.equal(good('919108f7-52d1-4320-9bac-f847db4148a8').version, 4);
  assert.equal(good('00000000-0000-0000-0000-000000000000').title, 'Nil UUID'); assert.equal(good('f'.repeat(32)).title, 'Max UUID');
});
test('inspector: accepted and rejected spellings', () => {
  const id = '919108f7-52d1-4320-9bac-f847db4148a8';
  for (const s of [id.toUpperCase(), `{${id}}`, `urn:uuid:${id}`, id.replaceAll('-', ''), ` "${id}", `]) assert.equal(good(s).id, id);
  for (const [s, re] of [['', /Paste/], ['xyz', /Character 1/], [id.slice(1), /31/], ['9191-08f752d1-4320-9bac-f847db4148a8', /hyphens/]] as [string, RegExp][]) { const r = inspectUuid(s); assert.ok(!r.ok); assert.match(r.why, re); }
});
test('output styles', () => {
  const id = '919108f7-52d1-4320-9bac-f847db4148a8';
  assert.equal(render([id, id], { upper: true, hyphens: false, wrap: 'single', comma: true }), `'${id.replaceAll('-', '').toUpperCase()}',\n'${id.replaceAll('-', '').toUpperCase()}'`);
});
