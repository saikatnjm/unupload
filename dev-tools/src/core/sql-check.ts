// A second opinion on the SQL formatter: splits SQL into tokens before and after formatting and compares them.
// Only spaces, line breaks and (when asked) the case of words may differ.

export type Lang = 'sql' | 'postgresql' | 'mysql' | 'mariadb' | 'sqlite' | 'transactsql' | 'plsql' | 'bigquery' | 'snowflake' | 'redshift' | 'spark' | 'trino' | 'duckdb' | 'clickhouse';
const OPS = ['..', '!~~*', '<->', '<#>', '~~*', '!~~', '-|-', '<<|', '|>>', '&<|', '|&>', '~~', '&<', '&>', '|/', '<=>', '->>', '#>>', '!~*', '||/', '**=', '<<=', '>>=', '->', '#>', '#-', '@>', '<@', '@@', '@?', '?|', '?&', '||', '&&', '::', ':=', '=>', '==', '>=', '<=', '<>', '!=', '!<', '!>', '^=', '~=', '!~', '~*', '<<', '>>', '**', '//', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '|>'];
const BACKSLASH: Lang[] = ['mysql', 'mariadb', 'bigquery', 'snowflake', 'spark', 'clickhouse', 'redshift'];

const FORMS = ['\\{\\{(?:[^{}]|\\{(?:[^{}]|\\{[^{}]*\\})*\\})*\\}\\}', '\\{\\{[\\s\\S]*?\\}\\}', '\\{%[\\s\\S]*?%\\}', '\\{#[\\s\\S]*?#\\}', '\\$\\{[^}]*\\}', '[#\\u0001]\\{[\\w.,=\\s]+\\}', '%\\(\\w+\\)[sdf]', '%s\\b',
  // %d is a value after = or LIMIT, but a%d is a remainder.
  `%[dfiu]\\b(?<=(?:[=<>(,+*/|-]|\\b(?:${['limit', 'offset', 'and', 'or', 'between', 'like', 'in', 'then', 'else', 'when', 'select', 'where', 'not', 'top', 'interval'].map((w) => w.replace(/./g, (c) => `[${c}${c.toUpperCase()}]`)).join('|')}))\\s*%[dfiu])`].join('|');
/** Placeholders of templates and drivers: {{ x }}, {% if %}, {# note #}, ${x}, #{x}, %(x)s and %s, with the letters that touch them, as in log_{{ day }}. Never changed in any way. */
export const PLACEHOLDER = `\\w*(?:${FORMS})(?:\\w|${FORMS})*`;
/** A bind name such as :id, a numbered ?1, or ?? (a name in some drivers, an escaped ? in others). A name must not start inside x::int, src:field or list[1:n]. */
export const BIND = '(?:(?<![\\w:\\])"`]):[A-Za-z_]\\w*|(?<![\\w:\\])}"`\']):\\d+|\\?\\d+|\\?\\?[|&]?)', BIND_CH = BIND.replace('|\\?\\d+', '').replace(/\|[^|]*:\\d\+/, ''); // in ClickHouse a?1:0 is a choice
/** In psql, :'id' and :"id" put a variable in as text or as a name. A space after the colon would break them. */
export const BIND_PG = `(?<![\\w:\\])}"\`']):(?:'[^'\\n]*'|"[^"\\n]*")|${BIND}`;
/** In Snowflake {'a': 1}:a reads a field, but {{ x }}:id and {% if x %}:id are templates. */
export const BIND_SF = BIND.replace('(?<!', "(?<!'|(?<![}%#])\\}|");
/** A Snowflake stage with its path, such as @db.stage/dt={{ ds }}/x.csv. A space would end the path. */
export const STAGE = `@(?=[~%\\w"{])(?:\\{\\{[\\s\\S]*?\\}\\}|"[^"]*"|[^\\s;,()'"])+`;
const STAGE_AT = new RegExp(STAGE, 'y');
/** A ClickHouse query parameter such as {id:UInt32}. */
const TYPED = '\\{\\s*\\w+\\s*:[^{}\']+\\}';
const HOLE = new RegExp(`${PLACEHOLDER}|${BIND}`, 'y'), HOLE_CH = new RegExp(`${PLACEHOLDER}|${BIND_CH}|${TYPED}`, 'y'), HOLE_PG = new RegExp(`${PLACEHOLDER}|${BIND_PG}`, 'y'), HOLE_SF = new RegExp(`${PLACEHOLDER}|${BIND_SF}`, 'y');
const CLOSE: Record<string, string> = { '[': ']', '{': '}', '(': ')', '<': '>' };
/** Databases where a comment can hold another comment. */
export const NESTED: Lang[] = ['sql', 'postgresql', 'transactsql', 'duckdb', 'redshift', 'spark', 'clickhouse'];
export interface Token { text: string; at: number; end: number; note: boolean; open?: boolean } // note: a comment, open: it never ends
const NO_DOLLAR: Lang[] = ['mysql', 'mariadb', 'transactsql', 'plsql', 'sqlite', 'bigquery', 'trino'];
// Standard SQL has no [a b] names, but people paste SQL Server queries without choosing it. x[1] stays a list index.
const NAME = /^[^[]?\[[A-Za-z_][^\]\n]*\]/;
const LETTER = /(?!\s)[\w$@\u0080-\uffff]/, LETTER_ORA = /(?!\s)[\w$\u0080-\uffff]/; // Oracle: in emp@db the @ is a sign of its own
/** True when comments can hold comments here. People also paste text from databases without that into Standard SQL, so there it depends on the text. */
export const nests = (sql: string, lang: Lang): boolean => (lang === 'sql' ? !scan(sql, lang, true).some((t) => t.open) : NESTED.includes(lang));
/** Reads from `from` and stops at the first space after `max` tokens. */
export function scan(sql: string, lang: Lang, nest = !sql.includes('/*') || nests(sql, lang), from = 0, max = Infinity): Token[] {
  const out: Token[] = [], n = sql.length, slash = BACKSLASH.includes(lang), hash = ['mysql', 'mariadb', 'bigquery', 'clickhouse'].includes(lang), holes = lang === 'clickhouse' ? HOLE_CH : lang === 'postgresql' || lang === 'redshift' ? HOLE_PG : lang === 'snowflake' ? HOLE_SF : HOLE, letter = lang === 'plsql' ? LETTER_ORA : LETTER;
  const quoted = (i: number, close: string, esc: boolean): number => {
    for (i++; i < n; i++) {
      if (esc && sql[i] === '\\') i++;
      else if (sql[i] === close) { if (sql[i + 1] === close) i++; else return i + 1; }
    }
    return n;
  };
  for (let i = from; i < n;) {
    const c = sql[i], two = sql.substr(i, 2);
    if (/\s/.test(c)) { if (out.length >= max) break; i++; continue; }
    let e = i, tok = '', note = false, open = false;
    holes.lastIndex = i;
    const hole = two === '::' || two === ':=' ? null : holes.exec(sql), q = lang === 'plsql' && /[nq]/i.test(c) ? /^n?q'([^\s])/i.exec(sql.slice(i, i + 4)) : null;
    STAGE_AT.lastIndex = i;
    const stage = c === '@' && lang === 'snowflake' ? STAGE_AT.exec(sql) : null;
    if (hole) e = i + hole[0].length;
    else if (stage) e = i + stage[0].length;
    else if (q) { // Oracle text such as q'[it's fine]'
      const end = sql.indexOf((CLOSE[q[1]] ?? q[1]) + "'", i + q[0].length);
      e = end < 0 ? n : end + 2;
    } else if (lang === 'bigquery' && /^(?:'''|""")/.test(sql.substr(i, 3))) {
      for (e += 3; e < n && !sql.startsWith(c.repeat(3), e); e++) if (sql[e] === '\\') e++;
      e = Math.min(n, e + 3);
    } else if (two === '--' || (c === '#' && hash) || (two === '//' && lang === 'snowflake')) {
      note = true;
      while (e < n && sql[e] !== '\n' && sql[e] !== '\r') e++;
      tok = sql.slice(i, e).trimEnd();
    } else if (two === '/*') {
      note = true;
      let k = 0;
      do { if (sql.startsWith('/*', e) && (k === 0 || nest)) { k++; e += 2; } else if (sql.startsWith('*/', e)) { k--; e += 2; } else e++; } while (k > 0 && e < n);
      open = k > 0;
      tok = sql.slice(i, e).replace(/\s+/g, ' ');
    } else if (c === "'") {
      const pre = out[out.length - 1]?.text;
      e = quoted(i, c, slash || (/^e$/i.test(pre ?? '') && /[eE]/.test(sql[i - 1] ?? '')));
    } else if (c === '"' || c === '`') e = quoted(i, c, slash && c === '"');
    else if (c === '[' && (lang === 'transactsql' || lang === 'sqlite' || (lang === 'sql' && NAME.test(sql.slice(Math.max(0, i - 1), i + 300)) && !/[\w\])]/.test(sql[i - 1] ?? '')))) e = quoted(i, ']', false);
    else if (c === '$' && !NO_DOLLAR.includes(lang) && /^\$(?:[A-Za-z_]\w*)?\$/.test(sql.slice(i, i + 80))) {
      const tag = /^\$\w*\$/.exec(sql.slice(i, i + 80))![0], end = sql.indexOf(tag, i + tag.length);
      e = end < 0 ? n : end + tag.length;
    } else if (letter.test(c) || (c === '#' && lang === 'transactsql' && /^##?\w/.test(sql.substr(i, 3)))) {
      if (c === '#') while (sql[e + 1] === '#') e++;
      const num = /^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(sql.slice(i, i + 80));
      e += num ? num[0].length : 1;
      while (e < n && letter.test(sql[e])) e++;
    } else e += (OPS.find((o) => sql.startsWith(o, i)) ?? c).length;
    out.push({ text: tok || sql.slice(i, e), at: i, end: e, note, ...(open && { open }) });
    i = e;
  }
  return out;
}

// In these databases two strings on separate lines are one string, but on the same line they are an error.
const JOINED: Lang[] = ['sql', 'postgresql', 'redshift', 'duckdb'];
// A letter that touches a string is part of it: x'ff' is bytes, but x 'ff' is a column named x with an alias.
const PREFIX = /^(?:[nbxer]|br|rb|nq)$/i;
export function tokens(sql: string, lang: Lang, list = scan(sql, lang)): string[] {
  const out: string[] = [];
  let last: Token | undefined;
  for (const t of list) {
    if (last && t.text[0] === "'" && last.text[0] === "'" && JOINED.includes(lang) && /[\r\n]/.test(sql.slice(last.end, t.at))) out.push('(line break)');
    if (last && /^['"]/.test(t.text) && last.end === t.at && PREFIX.test(last.text)) out.push('(prefix)');
    out.push(t.text); last = t;
  }
  return out;
}

// Words that change case. Names are case-sensitive in some databases, and some (ClickHouse, MySQL) allow most of these words
// as names. So a word counts only where the words around it leave no doubt. A keyword left alone is only a blemish; a changed name breaks a query.
type Test = (prev: string, next: string) => boolean;
const set = (s: string) => new Set(s.split(' ')), after = (s: string): Test => { const w = set(s); return (p) => w.has(p); }, before = (s: string): Test => { const w = set(s); return (_, n) => w.has(n); }, either = (...t: Test[]): Test => (p, n) => t.some((f) => f(p, n)), both = (...t: Test[]): Test => (p, n) => t.every((f) => f(p, n));
const OPEN = set('select where and or not in as on using having when then else between like ilike by from join distinct is union intersect except set into limit offset case');
/** The word before finished a value or a name, so an operator or a new clause comes now. */
const ended: Test = (p) => /[^\s(,;=<>+\-/|&^~!:.[{]$/.test(p) && !OPEN.has(p);
const start = after(' ; |>'), named: Test = (_, n) => /^(?:[\w"`[$@#{]|[^\x00-\x7f])/.test(n) && !OPEN.has(n), number: Test = (_, n) => /^(?:\d|[?:$@{(#]|%[s(]|all$|null$)/.test(n);
const objects = 'table view index database schema function procedure trigger sequence type', first = (s: string) => s.split(' ');
const RULES: Record<string, Test> = {
  select: () => true, not: () => true, null: () => true, true: () => true, false: () => true,
  from: (p, n) => ended(p, n) || ['', '(', ';', 'select', 'distinct'].includes(p), where: either(ended, start, (p, n) => p === '(' && named(p, n)), having: either(ended, start), as: ended, on: either(ended, after('select')), using: ended, and: ended, or: ended, between: ended, union: ended, intersect: ended, except: ended,
  is: both(ended, before('null not true false distinct unknown')), in: either(ended, after('not')), like: either(ended, after('not')), ilike: either(ended, after('not')), join: ended, distinct: after('select ( union intersect except is not'),
  asc: both(ended, before(' , ) ] ; |> nulls limit offset rows range groups fetch for union intersect except with settings')), desc: both(ended, before(' , ) ] ; |> nulls limit offset rows range groups fetch for union intersect except with settings')),
  group: before('by'), order: before('by'), partition: before('by'), by: after('group order partition'), limit: both(ended, number), offset: both(ended, number),
  case: (p, n) => ![',', ')', 'from', ''].includes(n) && !['from', 'join', 'into', 'table', 'update', '.'].includes(p), values: (p, n) => n === '(' && !['into', 'from', 'join', 'table', 'update', 'select', 'by'].includes(p),
  all: either(after('union intersect except'), (p, n) => /^[=<>!]/.test(p) && n === '('),
  left: before('join outer semi anti array any asof'), right: before('join outer semi anti any'), full: before('join outer'), inner: before('join any'), cross: before('join apply'), outer: before('join apply'), natural: before('join left right inner full'), array: both(before('join'), ended), apply: after('cross outer'), lateral: (p, n) => ['join', ','].includes(p) && n === '(',
  if: before('exists not'), add: before('column constraint primary foreign unique'), column: after('add drop alter rename'), merge: both(start, before('into')), matched: both(after('when not'), before('then and by')), do: before('update nothing'), nothing: after('do'), top: (p, n) => ['select', 'distinct'].includes(p) && /^[\d(@]/.test(n),
  insert: either(both(start, before('into overwrite or ignore')), (p, n) => p === 'then' && ['(', 'values', 'default'].includes(n)), into: either(after('insert ignore replace merge abort fail rollback'), both(ended, named)), delete: before('from'), update: (p, n) => ['', ';', 'for', 'do', 'key', ')'].includes(p) || (p === 'then' && n === 'set'),
  set: (p, n) => /[\w"`\])}]$/.test(p) && !OPEN.has(p) && !['by', 'table'].includes(p) && named(p, n), use: both(start, named),
  create: both(start, before(objects + ' or temporary temp unique materialized external')), alter: both(either(start, ended), before(objects + ' column')), drop: both(either(start, ended, after(',')), before(objects + ' column constraint if')), truncate: both(start, before('table')),
  ...Object.fromEntries(first(objects).map((w) => [w, after('create drop alter truncate replace temporary temp external unlogged materialized')])), index: after('create drop alter unique'),
  exists: (p, n) => n === '(' || ['if', 'not'].includes(p), with: both(after(' ; ( as'), named), recursive: after('with'), primary: before('key'), foreign: before('key'), key: after('primary foreign duplicate'), duplicate: both(after('on'), before('key')), references: both(ended, named), unique: before('( index key'),
  nulls: before('first last'), first: after('nulls'), last: after('nulls'), replace: both(after('or'), before(objects + ' temporary temp into materialized')), conflict: both(after('on'), before('( do on')), returning: both(ended, (_, n) => n === '*' || named('', n)), over: both(after(')'), before('(')),
  default: (p, n) => ended(p, n) && !['use', 'database', 'cluster', 'to', 'by', 'schema', 'table'].includes(p) && /^(?:[\d']|null$|true$|false$|current_)/.test(n), for: both(ended, before('update share')), share: after('for'),
  rows: both(ended, before('between unbounded current')), unbounded: before('preceding following'), preceding: both(ended, before('and )')), following: both(ended, before('and )')), current: before('row'), row: after('current'),
};
/** The positions of words whose case may change. */
function keywords(t: Token[], lang: Lang): Set<number> {
  const out = new Set<number>(), code = t.map((_, i) => i).filter((i) => !t[i].note); // comments do not count as neighbours
  const low = (k: number) => (k < 0 || k >= code.length ? '' : t[code[k]].text.toLowerCase());
  let cases = 0, merge = false;
  code.forEach((i, k) => {
    const w = low(k), before = low(k - 1), next = low(k + 1);
    // A word like offset that was just found to be a name must not count as a keyword for its neighbour.
    const prev = OPEN.has(before) && !out.has(code[k - 1]) ? `"${before}"` : before;
    if (w === ';') { cases = 0; merge = false; }
    if (!/^[a-z]+$/.test(w) || prev === '.' || next === '.' || prev === ':' || prev === '::') return; // not a word, or part of a longer name
    if (w === 'end') { if (cases > 0 && !['case', 'when', 'then', 'else'].includes(prev)) { cases--; out.add(i); } return; }
    if (prev === 'as' && !['select', 'with', 'not', 'case', 'null', 'true', 'false'].includes(w)) return; // an alias
    if (['select', ','].includes(prev) && [',', 'from', 'as', ''].includes(next) && !['null', 'true', 'false'].includes(w)) return; // a column in a list
    if (/^(?:[=<>!/%]|\|\|)/.test(next) && !/^%[s(]/.test(next)) return; // compared or calculated with, so it is a name
    if (/^[=<>]/.test(prev) && !['case', 'all', 'null', 'true', 'false', 'not', 'select'].includes(w)) return;
    if (lang === 'clickhouse' && next === '(' && ['and', 'or', 'not', 'in', 'like', 'ilike'].includes(w) && !ended(prev, next) && prev !== 'not') return; // these are functions too
    const branch = w === 'when' || w === 'then' || w === 'else';
    if (branch ? cases > 0 || (merge && w !== 'else') : Object.hasOwn(RULES, w) && RULES[w](prev, next)) { out.add(i); if (w === 'case') cases++; if (w === 'merge') merge = true; }
  });
  return out;
}
export function applyCase(sql: string, lang: Lang, mode: 'preserve' | 'upper' | 'lower'): string {
  if (mode === 'preserve') return sql;
  const t = scan(sql, lang), ok = keywords(t, lang);
  let out = '', at = 0;
  t.forEach((x, i) => { if (ok.has(i)) { out += sql.slice(at, x.at) + (mode === 'upper' ? x.text.toUpperCase() : x.text.toLowerCase()); at = x.end; } });
  return out + sql.slice(at);
}

/** Gives words back the spelling they had before. The formatter writes some types, such as array<int64>, in capitals. */
export function respell(before: string, after: string, lang: Lang): string {
  const a = scan(before, lang), b = scan(after, lang);
  if (a.length !== b.length || a.some((x, i) => x.text !== b[i].text && x.text.toLowerCase() !== b[i].text.toLowerCase())) return after;
  let out = '', at = 0;
  b.forEach((x, i) => { if (x.text !== a[i].text && /^\w+$/.test(x.text)) { out += after.slice(at, x.at) + a[i].text; at = x.end; } });
  return out + after.slice(at);
}

const SIGN = /^[<>=!~@#$%^&|*/?+:-]+$/, PART = /^[(),;[\]{}:]$|^::$/;
/** True when a space was put into something that may have been one thing, such as an unknown operator, 1..10, my-project.x or &name. Spaces known to be harmless are listed; every other one counts. */
function pulledApart(a: Token[], b: Token[], lang: Lang): boolean {
  const word = (t?: Token) => !!t && /[\w"`}\]\u0080-\uffff]$/.test(t.text), low = (i: number) => a[i]?.text.toLowerCase() ?? '';
  // For each token: is it in the list of tables after FROM? One pass with a level for each open bracket.
  let lists: boolean[] | undefined;
  const inFrom = (k: number): boolean => {
    if (!lists) {
      const up: { sel: boolean; from: boolean }[] = [];
      let now = { sel: true, from: false };
      lists = a.map((t, i) => {
        const w = t.text.toLowerCase();
        if (w === '(') { up.push(now); now = { sel: false, from: false }; }
        else if (w === ')') now = up.pop() ?? { sel: true, from: false };
        else if (w === 'select' || w === 'delete') now = { sel: true, from: false };
        else if (w === 'from') now.from = now.sel && low(i - 1) !== 'distinct'; // extract(day from a-b) is a subtraction
        else if ([';', 'where', 'by', 'having', 'set', 'values', 'on', 'limit', 'returning'].includes(w)) now.from = false;
        return now.from;
      });
    }
    return lists[k];
  };
  /** True when the word before a[k] says that a table name comes now. */
  const table = (k: number): boolean => ['join', 'into', 'update', 'table', 'view', 'exists', 'using', 'schema', 'database', 'use', 'function', 'procedure', 'call', 'insert', 'merge'].includes(low(k - 1)) || (['from', ','].includes(low(k - 1)) && inFrom(k - 1));
  return a.some((t, i) => {
    const p = a[i - 1];
    if (!p || p.note || t.note || p.end !== t.at || b[i - 1].end === b[i].at) return false;
    if (t.text === '-' && word(p) && a[i + 1]?.at === t.end && word(a[i + 1])) {
      // a-b is a subtraction, except where a table is expected and in a-b.c.d, which people paste from BigQuery.
      if (lang === 'sql' && low(i - 2) !== '.' && low(i + 2) === '.' && low(i + 4) === '.' && a[i + 4].at === a[i + 3].end) return true;
      let k = i - 1;
      while (k > 0 && a[k - 1].end === a[k].at && (word(a[k - 1]) || ['.', '-'].includes(a[k - 1].text))) k--;
      return table(k);
    }
    if (/^[@#$]+$/.test(p.text)) return !((p.text === '@' && t.text === '-') || (p.text === '#' && ended(low(i - 2), ''))); // $(name)
    if (['%', '&', '&&', '<'].includes(p.text) && (word(t) || (p.text === '&' && /^u$/i.test(low(i - 2)) && a[i - 2].end === p.at))) return !ended(low(i - 2), '') || (p.text === '&' && /^['"]/.test(t.text)); // %x or <x> where a value was expected, U&'text'
    if (PART.test(p.text) || PART.test(t.text)) return false;
    if (p.text === '..' || t.text === '..') return lang !== 'plsql';
    const sp = SIGN.test(p.text), st = SIGN.test(t.text);
    if (sp && st) return !(['-', '+'].includes(t.text) || (t.text === '?' && p.text !== '?') || (t.text === '!' && /^(?:&&|\|\||=)$/.test(p.text)) || (p.text === '?' && !/^[?|&]/.test(t.text)) || (t.text === '~' && /^[&|^=+*/-]$/.test(p.text)) || (p.text === '*' && low(i - 2) === '.'));
    if (t.text[0] === "'" || t.text === '.' || p.text === '.') return false; // date'2026-01-01'; tokens() looks at x'ff'
    return !sp && !st; // one sign between two values is an ordinary operator
  });
}

/** True when both texts have the same tokens in the same order. With anyCase, language words may differ in case, names may not. */
export function sameSql(before: string, after: string, lang: Lang, anyCase: boolean): boolean {
  const norm = (s: string) => (anyCase ? applyCase(s, lang, 'upper') : s), x = norm(before), y = norm(after), s = scan(x, lang), t = scan(y, lang), a = tokens(x, lang, s), b = tokens(y, lang, t);
  return s.length === t.length && a.length === b.length && a.every((w, i) => w === b[i]) && !pulledApart(s, t, lang);
}
