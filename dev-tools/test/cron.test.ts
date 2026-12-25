import test from 'node:test';
import assert from 'node:assert/strict';
import { Cron as Croner } from 'croner';
import { CronError, describe, nextRuns, offsetAt, parseCron } from '../src/core/cron.ts';

const T = (s: string) => Date.parse(s);
const runs = (e: string, tz: string, from: string, n: number) => nextRuns(parseCron(e), tz, T(from), n);
const iso = (e: string, tz: string, from: string, n: number) => runs(e, tz, from, n).map((r) => (r.at === null ? 'skipped' : new Date(r.at).toISOString().slice(0, 16)));

test('descriptions', () => {
  const cases: [string, string][] = [
    ['* * * * *', 'Every minute'], ['*/15 * * * *', 'Every 15 minutes'], ['0 * * * *', 'Every hour, on the hour'], ['1 * * * *', 'Every hour, at 1 minute past'],
    ['0 9 * * 1-5', 'At 09:00, Monday to Friday'], ['0 9 * * 1,5', 'At 09:00, on Monday and Friday'], ['30 18 * * SUN', 'At 18:30, every Sunday'], ['0 9 * * 7', 'At 09:00, every Sunday'],
    ['0 0 1 * *', 'At 00:00, on the 1st of the month'], ['0 0 1,15 1,7 *', 'At 00:00, on the 1st and 15th of the month, in January and July'],
    ['0 0 13 * 5', 'At 00:00, on the 13th of the month and also on every Friday'], ['0 0 */2 * 1', 'At 00:00, on the 1st, 3rd, 5th, 7th, 9th, 11th, 13th, 15th, 17th, 19th, 21st, 23rd, 25th, 27th, 29th and 31st of the month, but only when that day is Monday'],
    ['*/10 9-17 * * *', 'Every 10 minutes from 09:00 to 17:50, every day'], ['* 9 * * *', 'Every minute from 09:00 to 09:59, every day'], ['0 */6 * * *', 'Every 6 hours, at 00:00, 06:00 and so on'],
    ['5 9,17 * * *', 'At 09:05 and 17:05, every day'], ['@weekly', 'At 00:00, every Sunday'], ['0 9 * * 5-7', 'At 09:00, Friday to Sunday'],
  ];
  for (const [e, want] of cases) assert.equal(describe(parseCron(e)).text, want, e);
});
test('day fields that cover everything, and very old dates', () => {
  for (const e of ['0 0 1-31 * 1', '0 0 1 * 0-6']) { const d = describe(parseCron(e)); assert.equal(d.text, 'At 00:00, every day', e); assert.match(d.cautions.join(), /every day/); assert.equal(runs(e, 'UTC', '2026-12-25T00:00Z', 3)[2].at, T('2026-12-28T00:00Z')); }
  assert.equal(describe(parseCron('0 0 1-31 * *')).text, 'At 00:00, every day'); assert.equal(describe(parseCron('0 0 * * 0-6')).cautions.length, 0);
  assert.ok(Math.abs(offsetAt('Asia/Dhaka', -60000000000000) - 21700000) < 60000); assert.ok(Math.abs(offsetAt('Asia/Dhaka', -70000000000000) - 21700000) < 60000);
});
test('cautions', () => {
  const c = (e: string) => describe(parseCron(e)).cautions.join(' ');
  assert.match(c('*/7 * * * *'), /does not divide evenly/); assert.equal(c('*/5 * * * *'), ''); assert.match(c('* 9 * * *'), /60 times/);
  assert.match(c('0 0 30 2 *'), /never runs/); assert.match(c('0 0 31 * *'), /skipped/); assert.match(c('0 0 13 * 5'), /either one/); assert.match(c('0 0 */2 * *'), /1st of each month/);
});
test('errors name the problem', () => {
  const bad: [string, RegExp][] = [['60 * * * *', /0 to 59/], ['* * * *', /day of week/], ['0 0 0 * *', /1 to 31/], ['*/0 * * * *', /1 or more/], ['0 22-2 * * *', /22-23,0-2/], ['0 0 * * 5-0', /5-7/], ['0 0 L * *', /Quartz/], ['0 0 * * 5#2', /Quartz/], ['0 0 12 * * ?', /seconds/], ['a * * * *', /not a valid minute/], ['1,,2 * * * *', /empty part/], ['', /Type/], ['@reboot', /starts/], ['@foo', /not a known/], ['0 0 * FOO *', /JAN|FEB/]];
  for (const [e, re] of bad) assert.throws(() => parseCron(e), (x) => x instanceof CronError && re.test(x.message), e);
  assert.match(parseCron('0 5 * * * /usr/bin/backup --all').notes.join(), /command/);
  assert.match(parseCron('5/15 * * * *').notes.join(), /5-59\/15/);
});
test('daylight saving: skipped and repeated times', () => {
  // New York 2027: clocks go forward 14 March 02:00, back 7 November 02:00.
  assert.deepEqual(iso('30 2 * * *', 'America/New_York', '2027-03-13T12:00Z', 2), ['skipped', '2027-03-15T06:30', '2027-03-16T06:30']);
  const back = runs('30 1 * * *', 'America/New_York', '2027-11-07T00:00Z', 3);
  assert.deepEqual(back.map((r) => [new Date(r.at!).toISOString().slice(0, 16), r.repeat]), [['2027-11-07T05:30', 1], ['2027-11-07T06:30', 2], ['2027-11-08T06:30', 0]]);
  assert.deepEqual(iso('*/30 1 * * *', 'America/New_York', '2027-11-07T00:00Z', 4), ['2027-11-07T05:00', '2027-11-07T05:30', '2027-11-07T06:00', '2027-11-07T06:30']);
  assert.deepEqual(iso('0 9 * * *', 'America/New_York', '2027-03-13T00:00Z', 2), ['2027-03-13T14:00', '2027-03-14T13:00']); // same local time, new offset
  assert.deepEqual(iso('30 1 * * *', 'Europe/London', '2027-03-27T12:00Z', 1), ['skipped', '2027-03-29T00:30']);
  assert.deepEqual(iso('15 2 * * *', 'Australia/Lord_Howe', '2027-10-02T00:00Z', 1), ['skipped', '2027-10-03T15:15']); // half-hour change
});
test('zones, leap days and never', () => {
  assert.deepEqual(iso('0 9 * * *', 'Asia/Dhaka', '2026-12-25T00:00Z', 1), ['2026-12-25T03:00']);
  assert.deepEqual(iso('0 9 * * *', 'Asia/Kathmandu', '2026-12-25T00:00Z', 1), ['2026-12-25T03:15']);
  assert.deepEqual(iso('0 0 29 2 *', 'UTC', '2026-12-25T00:00Z', 2), ['2028-02-29T00:00', '2032-02-29T00:00']);
  assert.deepEqual(iso('0 0 30 2 *', 'UTC', '2026-12-25T00:00Z', 2), []);
  assert.deepEqual(iso('0 0 * * *', 'UTC', '2026-12-25T00:00Z', 1), ['2026-12-26T00:00']); // strictly after
  assert.deepEqual(iso('0 0 13 * 5', 'UTC', '2027-08-07T00:00Z', 3), ['2027-08-13T00:00', '2027-08-20T00:00', '2027-08-27T00:00']);
});
test('agrees with croner on random expressions (UTC and Dhaka, no clock changes)', () => {
  let seed = 3; const rnd = (n: number) => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) % n;
  const field = (a: number, b: number) => { const x = a + rnd(b - a + 1), y = x + rnd(b - x + 1); return ['*', String(x), `${x}-${y}`, `${x}-${y}/${1 + rnd(5)}`, `${x},${y}`][rnd(5)]; };
  for (let k = 0; k < 400; k++) {
    const e = [field(0, 59), field(0, 23), field(1, 28), field(1, 12), field(0, 6)].join(' '), tz = k % 2 ? 'UTC' : 'Asia/Dhaka', from = T('2026-12-25T00:00Z') + rnd(1e6) * 60e3;
    const mine = nextRuns(parseCron(e), tz, from, 4).map((r) => r.at), theirs = new Croner(e, { timezone: tz, legacyMode: true, paused: true } as never).nextRuns(4, new Date(from)).map((d) => d.getTime());
    assert.deepEqual(mine, theirs, `${e} ${tz} ${new Date(from).toISOString()}`);
  }
});
test('7 with a step starts on Sunday', () => { for (const x of ['0/2', 'SUN/2']) assert.deepEqual(describe(parseCron('0 0 * * 7/2')), describe(parseCron(`0 0 * * ${x}`))); assert.match(describe(parseCron('0 0 * * 7/2')).text, /Sunday/); });
test('29 February', () => { assert.deepEqual(describe(parseCron('0 0 29 2 *')).cautions, ['29 February exists only in leap years.']); });
test('advice for backwards ranges works when typed, and Quartz weekdays are pointed out', () => {
  for (const [e, w] of [['0 0 * * 7-2', '0-2'], ['0 0 * * 7-SAT', '0-SAT'], ['0 0 * * 5-1', '5-6,0-1'], ['0 22-2/2 * * *', '0,2,22'], ['0 0 * * 5-1/2', '0,5'], ['50-10/20 * * * *', '10,50'], ['0 0 1 11-2 *', '11-12,1-2'], ['0 0 1 11-3/2 *', '1,3,11']]) {
    let m = ''; try { parseCron(e); } catch (x) { m = (x as Error).message; } const got = /Write (\S+) instead/.exec(m)?.[1]; assert.equal(got, w, e);
    parseCron(e.split(' ').map((f) => (/\d-/.test(f) ? w : f)).join(' '));
  }
  assert.throws(() => parseCron('0 0 9 ? * 2-6'), /try 0 9 \? \* 2-6\. Check the weekday/); assert.throws(() => parseCron('0 0 9 * * MON-FRI'), /try 0 9 \* \* MON-FRI\.$/);
});
