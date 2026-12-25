// Unix timestamps in seconds, milliseconds, microseconds or nanoseconds, kept exact with BigInt.
import { instants, offsetAt } from './cron.ts';

export type Unit = 's' | 'ms' | 'us' | 'ns';
export const UNITS: Record<Unit, { name: string; digits: number }> = { s: { name: 'seconds', digits: 0 }, ms: { name: 'milliseconds', digits: 3 }, us: { name: 'microseconds', digits: 6 }, ns: { name: 'nanoseconds', digits: 9 } };
export interface Moment { ns: bigint; unit: Unit | null; notes: string[] }
export class TimeError extends Error {}

const LIMIT = (8_640_000_000_000_000n - 86_400_000n) * 1_000_000n; // the furthest a JavaScript date can go, less a day for time zones
/** Milliseconds, rounded down, so a time before 1970 keeps its own second. */
export const toMs = (ns: bigint): number => Number((ns - (((ns % 1_000_000n) + 1_000_000n) % 1_000_000n)) / 1_000_000n);
const pow = (d: number) => 10n ** BigInt(d);

export function readTime(input: string, tz: string, unit: Unit | 'auto' = 'auto'): Moment {
  const s = input.trim(), notes: string[] = [];
  if (!s) throw new TimeError('Type a timestamp or a date.');
  let m = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(s.replace(/[,_](?=\d{3})/g, ''));
  if (m) {
    const n = m[2].replace(/^0+(?=\d)/, '').length;
    const u: Unit = unit !== 'auto' ? unit : n <= 11 ? 's' : n <= 14 ? 'ms' : n <= 17 ? 'us' : 'ns';
    const left = 9 - UNITS[u].digits, frac = (m[3] ?? '').slice(0, left).padEnd(left, '0');
    let ns = BigInt(m[2]) * pow(left) + BigInt(frac || '0');
    if ((m[3] ?? '').length > left && /[1-9]/.test(m[3].slice(left))) notes.push('Digits smaller than a nanosecond were dropped.');
    if (m[1] === '-') ns = -ns;
    if (ns > LIMIT || ns < -LIMIT) throw new TimeError(`That is too far from 1970 to show as a date. ${unit === 'auto' ? '' : 'Check the unit.'}`.trim());
    if (/^(19|20)\d{2}(0[1-9]|1[0-2])([0-2]\d|3[01])$/.test(s)) notes.push(`Read as a timestamp. If you meant a date, write ${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}.`);
    return { ns, unit: u, notes };
  }
  m = /^(\d{4})-(\d\d)-(\d\d)(?:[T ]+(\d\d):(\d\d)(?::(\d\d)(?:[.,](\d{1,9})\d*)?)?\s*(Z|UTC|GMT|[+-]\d\d(?::?\d\d)?)?)?$/i.exec(s);
  if (!m) throw new TimeError('This is not a timestamp or a date like 2026-12-25 09:30.');
  const [y, mo, d, h, mi, sec] = m.slice(1, 7).map((x) => Number(x ?? 0)), wall = Date.UTC(y, mo - 1, d, h, mi, sec);
  const w = new Date(wall);
  if (y < 100 || w.getUTCMonth() !== mo - 1 || w.getUTCDate() !== d || h > 23 || mi > 59 || sec > 59) throw new TimeError(sec === 60 ? 'Unix time has no leap seconds, so :60 cannot be converted.' : 'This date or time does not exist.');
  if (/[.,]\d{10}/.test(s)) notes.push('Digits smaller than a nanosecond were dropped.');
  const extra = BigInt((m[7] ?? '').padEnd(9, '0'));
  let at: number;
  if (m[8]) {
    const o = /^([+-])(\d\d):?(\d\d)?$/.exec(m[8]);
    if (o && (Number(o[2]) * 60 + Number(o[3] ?? 0) > 840 || Number(o[3] ?? 0) > 59)) throw new TimeError(`${m[8]} is not a real offset. Offsets go from -14:00 to +14:00.`);
    at = wall - (o ? (o[1] === '-' ? -1 : 1) * (Number(o[2]) * 60 + Number(o[3] ?? 0)) * 60000 : 0);
  } else {
    const all = instants(tz, wall);
    if (!all.length) throw new TimeError(`Clocks in ${tz} go forward past this time, so it does not exist there.`);
    if (all.length > 1) notes.push(`Clocks in ${tz} go back, so this time happens twice. This is the first one. The second is ${(all[1] - all[0]) / 60000} minutes later.`);
    at = all[0];
  }
  if (!Number.isFinite(at)) throw new TimeError('That is too far from 1970 to show as a date.');
  return { ns: BigInt(at) * 1_000_000n + extra, unit: null, notes };
}
/** The moment as a whole number in a unit, rounded down. */
export function inUnit(ns: bigint, u: Unit): string {
  const p = pow(9 - UNITS[u].digits);
  return String((ns - (((ns % p) + p) % p)) / p);
}
const pad = (n: number, w = 2) => String(n).padStart(w, '0');
/** ISO 8601 in a zone, with as many decimals as the moment needs. */
export function iso(ns: bigint, tz: string): string {
  const ms = toMs(ns), off = tz === 'UTC' ? 0 : offsetAt(tz, ms), d = new Date(ms + off), y = d.getUTCFullYear();
  const frac = String(((ns % 1_000_000_000n) + 1_000_000_000n) % 1_000_000_000n).padStart(9, '0').replace(/(?:0{3})+$/, '');
  const o = Math.round(Math.abs(off) / 60000);
  return `${y < 0 || y > 9999 ? (y < 0 ? '-' : '+') + pad(Math.abs(y), 6) : pad(y, 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}${frac && '.' + frac}${tz === 'UTC' ? 'Z' : (off < 0 ? '-' : '+') + pad(Math.floor(o / 60)) + ':' + pad(o % 60)}`;
}
