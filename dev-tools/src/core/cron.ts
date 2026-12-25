// Standard five-field cron: parse, describe in English, and list the next runs in any time zone.

export interface Field { name: string; min: number; max: number; names?: string[] }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const FIELDS: Field[] = [
  { name: 'minute', min: 0, max: 59 }, { name: 'hour', min: 0, max: 23 }, { name: 'day of month', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12, names: MONTHS }, { name: 'day of week', min: 0, max: 7, names: DAYS },
];
const MACROS: Record<string, string> = {
  '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *',
};

export class CronError extends Error { field: number; constructor(message: string, field = -1) { super(message); this.field = field; } }

export interface Cron { fields: string[]; sets: number[][]; star: boolean[]; notes: string[] }

function parseField(raw: string, f: Field, idx: number, notes: string[]): number[] {
  const fail = (m: string): never => { throw new CronError(m, idx); };
  const label = f.name[0].toUpperCase() + f.name.slice(1);
  const num = (s: string): number => {
    if (/^\d{1,4}$/.test(s)) {
      const v = Number(s);
      if (v < f.min || v > f.max) fail(`${label} must be from ${f.min} to ${f.max}, but this says ${s}.`);
      return v;
    }
    const k = f.names?.findIndex((x) => x.slice(0, 3).toLowerCase() === s.toLowerCase()) ?? -1;
    if (k >= 0) return k + f.min;
    if (/^L|L$|W$|#/i.test(s) && idx !== 3) fail(`"${s}" is Quartz syntax (Java schedulers). Standard cron has no L, W or #.`);
    return fail(s === '' ? `The ${f.name} field has an empty part. Check for a stray comma, dash or slash.` : `"${s}" is not a valid ${f.name}.${f.names ? ` Use a number or a three-letter name such as ${f.names[1].slice(0, 3).toUpperCase()}.` : ''}`);
  };
  const out = new Set<number>();
  for (const part of raw.split(',')) {
    const [range, stepText, extra] = part.split('/');
    if (extra !== undefined) fail(`"${part}" has more than one slash.`);
    let step = 1;
    if (stepText !== undefined) {
      if (!/^\d{1,4}$/.test(stepText) || Number(stepText) === 0) fail(`The step after / must be a whole number of 1 or more, but this says "${stepText}".`);
      step = Number(stepText);
    }
    let a: number, b: number;
    if (range === '*' || range === '?') {
      if (range === '?') notes.push(`? comes from Quartz. It is read here as *, but Linux cron does not accept it.`);
      a = f.min; b = idx === 4 ? 6 : f.max;
    } else {
      const ends = range.split('-');
      if (ends.length > 2) fail(`"${range}" is not a valid range.`);
      a = num(ends[0]);
      b = ends.length === 2 ? num(ends[1]) : a;
      if (a > b) {
        const size = f.max - f.min + 1 - (idx === 4 && f.max === 7 ? 1 : 0), list: number[] = [];
        if (step > 1) for (let v = a; v <= b + size; v += step) list.push((v - f.min) % size + f.min);
        const fix = step > 1 ? [...new Set(list)].sort((x, y) => x - y).join() : idx === 4 && a === 7 ? `0-${ends[1]}` : idx === 4 && b === 0 ? `${a}-7` : `${ends[0]}-${idx === 4 ? 6 : f.max},${f.min}-${ends[1]}`;
        fail(`The range ${range} goes backwards. Write ${fix} instead.`);
      }
      if (ends.length === 1 && stepText !== undefined) {
        if (idx === 4 && a === 7) a = 0; // both mean Sunday
        b = idx === 4 ? 6 : f.max;
        notes.push(`${part} is not accepted by every cron. The safe way to write it is ${a}-${b}/${step}.`);
      }
    }
    for (let v = a; v <= b; v += step) out.add(idx === 4 ? v % 7 : v);
  }
  return [...out].sort((x, y) => x - y);
}

export function parseCron(input: string): Cron {
  let text = input.trim();
  const notes: string[] = [];
  if (!text) throw new CronError('Type a cron expression, for example 0 9 * * 1-5.');
  if (text[0] === '@') {
    const word = text.split(/\s+/)[0].toLowerCase();
    if (word === '@reboot') throw new CronError('@reboot runs once when the machine starts, so it has no schedule to show.');
    if (!MACROS[word]) throw new CronError(`${word} is not a known shortcut. Use ${Object.keys(MACROS).join(', ')}.`);
    notes.push(`${word} is short for ${MACROS[word]}.`);
    text = MACROS[word];
  }
  const parts = text.split(/\s+/);
  if (parts.length < 5) throw new CronError(`A cron expression has five fields, but this has ${parts.length}. The missing one is: ${FIELDS[parts.length].name}.`);
  if (parts.length > 5) {
    const extra = parts.slice(5);
    if (parts.length <= 7 && extra.every((x) => /^[\d*?,\-/LW#]+$|^[A-Z]{3}([-,][A-Z]{3})*$/i.test(x)))
      throw new CronError(`This has ${parts.length} fields. Standard cron has five. Six or seven usually means a seconds field comes first (Quartz, Spring): try ${parts.slice(1, 6).join(' ')}.${/(?:^|[,-])\d/.test(parts[5]) ? ' Check the weekday numbers too: Quartz counts Sunday as 1, but standard cron counts it as 0.' : ''}`);
    notes.push('Everything after the fifth field was read as the command and ignored.');
  }
  const fields = parts.slice(0, 5);
  const sets = fields.map((p, i) => parseField(p, FIELDS[i], i, notes));
  return { fields, sets, star: fields.map((p) => p[0] === '*' || p[0] === '?'), notes: [...new Set(notes)] };
}

// ---- English ----------------------------------------------------------------------------------------------

const two = (n: number) => String(n).padStart(2, '0');
const ordinal = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
const join = (a: string[]) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
function runs(a: number[]): [number, number][] {
  const out: [number, number][] = [];
  for (const v of a) { const l = out[out.length - 1]; if (l && v === l[1] + 1) l[1] = v; else out.push([v, v]); }
  return out;
}
const spans = (a: number[], f: (n: number) => string) => join(runs(a).flatMap(([x, y]) => (y - x >= 2 ? [`${f(x)} to ${f(y)}`] : y > x ? [f(x), f(y)] : [f(x)])));
/** The even step that covers the whole cycle from 0, or 0. */
const evenStep = (a: number[], size: number) => { const s = size / a.length; return a.length > 1 && Number.isInteger(s) && a.every((v, i) => v === i * s) ? s : 0; };

function timePhrase(M: number[], H: number[]): { text: string; everyDay: boolean } {
  const allM = M.length === 60, allH = H.length === 24, step = evenStep(M, 60), hours = runs(H);
  const windows = () => join(hours.map(([a, b]) => `from ${two(a)}:${two(M[0])} to ${two(b)}:${two(M[M.length - 1])}`));
  if (allM || step) {
    const every = allM ? 'Every minute' : `Every ${step} minutes`;
    return { text: allH ? every : `${every} ${windows()}`, everyDay: !allH };
  }
  if (M.length === 1) {
    if (allH) return { text: M[0] === 0 ? 'Every hour, on the hour' : `Every hour, at ${M[0]} minute${M[0] === 1 ? '' : 's'} past`, everyDay: false };
    const hs = evenStep(H, 24);
    if (hs && H.length > 2) return { text: `Every ${hs} hours, at ${H.slice(0, 2).map((h) => two(h) + ':' + two(M[0])).join(', ')} and so on`, everyDay: false };
    if (hours.length === 1 && H.length > 2) return { text: `Every hour ${windows()}`, everyDay: true };
  }
  if (M.length * H.length <= 8) return { text: 'At ' + join(H.flatMap((h) => M.map((m) => `${two(h)}:${two(m)}`))), everyDay: true };
  const mins = `At minute${M.length > 1 ? 's' : ''} ${spans(M, String)}`;
  return { text: allH ? `${mins} of every hour` : `${mins} of these hours: ${spans(H, two)}`, everyDay: !allH };
}

export function describe(c: Cron): { text: string; cautions: string[] } {
  const [M, H, D, Mo, W] = c.sets;
  const t = timePhrase(M, H), cautions: string[] = [];
  const allD = D.length === 31, allW = W.length === 7;
  const days = `the ${spans(D, ordinal)}`;
  const week = spans([...W].sort((a, b) => (a || 7) - (b || 7)).map((x) => x || 7), (n) => DAYS[n % 7]);
  let when = '';
  const either = !c.star[2] && !c.star[4]; // cron then runs when one of the two day fields matches
  if ((allD && allW) || (either && (allD || allW))) when = t.everyDay ? ', every day' : '';
  else if (allD) when = W.length === 1 ? `, every ${week}` : `, ${runs(W.map((x) => x || 7).sort((a, b) => a - b)).length === 1 && W.length > 2 ? '' : 'on '}${week}`;
  else if (allW) when = `, on ${days} of the month`;
  else if (c.star[2] || c.star[4]) when = `, on ${days} of the month, but only when that day is ${week.replace(/ and /, ' or ')}`;
  else when = `, on ${days} of the month and also on every ${week}`;
  if (Mo.length < 12) when += `, in ${spans(Mo, (n) => MONTHS[n - 1])}`;

  if (either && allD !== allW) cautions.push('One day field covers every day. Neither field starts with *, so cron runs when either one matches, which is every day.');
  if (!allD && !allW) {
    if (c.star[2] || c.star[4]) cautions.push('One day field starts with *, so Linux cron needs both day fields to match. Some other schedulers run when either one matches. Check yours.');
    else cautions.push('Both day fields are set, so cron runs when either one matches, not only when both do.');
  }
  const uneven = (set: number[], raw: string, size: number, unit: string) => {
    const m = /^\*\/(\d+)$/.exec(raw);
    if (m && Number(m[1]) > 1 && size % Number(m[1])) cautions.push(`${raw} does not divide evenly: it starts again at ${unit === 'day' ? 'the 1st of each month' : `0 each ${unit === 'minute' ? 'hour' : 'day'}`}, so the last gap is shorter.` + (set.length === 1 ? ' Here it matches only once.' : ''));
  };
  uneven(M, c.fields[0], 60, 'minute'); uneven(H, c.fields[1], 24, 'hour');
  if (/^\*\/\d+$/.test(c.fields[2]) && !allD) uneven(D, c.fields[2], 0.5, 'day');
  if (c.fields[0] === '*' && H.length < 24) cautions.push(`The minute is *, so this runs 60 times in each matching hour. For once an hour, use 0 ${c.fields.slice(1).join(' ')}.`);
  if (allW && !either) {
    const longest = Math.max(...Mo.map((m) => [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]));
    if (D[0] > longest) cautions.push('This date does not exist, so the job never runs.');
    else if (D[0] === 29 && Mo.length === 1 && Mo[0] === 2) cautions.push('29 February exists only in leap years.');
    else if (!allD && D[0] > 28) cautions.push(`Months without a ${ordinal(D[0])} are skipped.`);
  }
  return { text: t.text + when, cautions };
}

// ---- Next runs --------------------------------------------------------------------------------------------

const HOUR = 3600e3, DAY = 24 * HOUR;
const formats = new Map<string, Intl.DateTimeFormat>();
/** Milliseconds that local time is ahead of UTC in a zone at an instant. */
export function offsetAt(tz: string, t: number): number {
  let f = formats.get(tz);
  if (!f) formats.set(tz, (f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', era: 'short', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })));
  const p: Record<string, number> = {};
  let bc = false;
  for (const x of f.formatToParts(t)) if (x.type === 'era') bc = x.value[0] === 'B'; else p[x.type] = Number(x.value);
  const d = new Date(0); // Date.UTC would read the years 0 to 99 as 1900 to 1999
  d.setUTCFullYear(bc ? 1 - p.year : p.year, p.month - 1, p.day);
  return d.setUTCHours(p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000;
}
/** The instants at which a zone's clocks show a wall time (given as if it were UTC): none, one or two. */
export function instants(tz: string, wall: number): number[] {
  const offs = new Set([offsetAt(tz, wall - DAY), offsetAt(tz, wall), offsetAt(tz, wall + DAY)]);
  return [...offs].map((o) => wall - o).filter((t) => t + offsetAt(tz, t) === wall).sort((a, b) => a - b);
}

export interface Run { wall: number; at: number | null; offset: number; repeat: 0 | 1 | 2 } // at null: this local time is skipped by a clock change

/** Next `count` real runs after `from`, plus any skipped local times that fall between them. Looks up to 30 years ahead. */
export function nextRuns(c: Cron, tz: string, from: number, count: number): Run[] {
  const [M, H, D, Mo, W] = c.sets, out: Run[] = [];
  const has = (a: number[]) => { const s = new Set(a); return (n: number) => s.has(n); };
  const inD = has(D), inMo = has(Mo), inW = has(W), both = c.star[2] || c.star[4];
  let day = Math.floor((from + offsetAt(tz, from)) / DAY) * DAY - DAY, found = 0;
  for (let k = 0; k < 366 * 30 && found < count; k++, day += DAY) {
    const d = new Date(day);
    if (!inMo(d.getUTCMonth() + 1)) continue;
    const a = inD(d.getUTCDate()), b = inW(d.getUTCDay());
    if (!(both ? a && b : a || b)) continue;
    const o = offsetAt(tz, day - DAY), plain = o === offsetAt(tz, day + DAY / 2) && o === offsetAt(tz, day + 2 * DAY);
    const list: Run[] = [];
    for (const h of H) for (const m of M) {
      const wall = day + h * HOUR + m * 60e3;
      if (plain) { list.push({ wall, at: wall - o, offset: o, repeat: 0 }); continue; }
      const at = instants(tz, wall);
      if (!at.length) list.push({ wall, at: null, offset: 0, repeat: 0 });
      at.forEach((t, i) => list.push({ wall, at: t, offset: wall - t, repeat: at.length > 1 ? ((i + 1) as 1 | 2) : 0 }));
    }
    // A skipped time sorts where it would have been under the offset before the change.
    const key = (r: Run) => r.at ?? r.wall - o;
    list.sort((x, y) => key(x) - key(y));
    for (const r of list) {
      if (key(r) <= from || found >= count) continue;
      out.push(r);
      if (r.at !== null) found++;
    }
  }
  return out;
}
