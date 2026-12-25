import * as sf from 'sql-formatter';
import { type Lang, BIND, BIND_CH, BIND_PG, BIND_SF, NESTED, nests, PLACEHOLDER, STAGE, applyCase, respell, sameSql, scan } from '../core/sql-check.ts';
import { split, unline } from '../core/sql-script.ts';
import { serve } from './ui.ts';

// Small additions to what the formatter knows.
type Opt = sf.DialectOptions['tokenizerOptions'];
const extend = (d: sf.DialectOptions, more: (o: Opt) => Partial<Opt>): sf.DialectOptions => ({ ...d, tokenizerOptions: { ...d.tokenizerOptions, ...more(d.tokenizerOptions) } });
const bytes = (...prefixes: string[]) => (o: Opt): Partial<Opt> => ({ stringTypes: [{ quote: "''-raw", prefixes, requirePrefix: true }, ...o.stringTypes] });
const pipes = (o: Opt): Partial<Opt> => ({ operators: ['|>', ...(o.operators ?? [])] });
// The formatter would read 1..10 as 1. and .10, so it sees a stand-in for the two dots.
const DOT = '\u0002', DOTS = DOT + DOT;
// In Snowflake x:a reads a field, but in {'a': 1} the colon only divides, so there the formatter sees a stand-in.
const COLON = '\u0003';
const fields = (s: string): string => {
  if (!/\{\s*'/.test(s) || s.includes(COLON)) return s;
  const t = scan(s, 'snowflake').filter((x) => !x.note);
  let out = '', at = 0, depth = 0;
  t.forEach((x, i) => {
    if (x.text === '{') depth++; else if (x.text === '}') depth--;
    else if (x.text === ':' && depth > 0 && t[i - 1].text[0] === "'" && ['{', ','].includes(t[i - 2]?.text)) { out += s.slice(at, x.at) + COLON; at = x.end; }
  });
  return out + s.slice(at);
};
// MySQL refuses a space between these names and the bracket.
const TOUCH = 'NOW CURDATE CURTIME DATE_ADD DATE_SUB ADDDATE SUBDATE GROUP_CONCAT SUBSTR MID STD STDDEV VARIANCE BIT_AND BIT_OR BIT_XOR SYSDATE SESSION_USER SYSTEM_USER VAR_POP VAR_SAMP STDDEV_POP STDDEV_SAMP JSON_ARRAYAGG JSON_OBJECTAGG'.split(' ');
const USER = { regex: '\\w+@\\w[\\w.]*' }; // u@localhost
const DIALECTS: Record<Lang, sf.DialectOptions> = {
  // The first choice in the list is Standard SQL, so it also takes the common additions that several databases share.
  sql: extend({ ...sf.sql, tokenizerOptions: { ...sf.sql.tokenizerOptions, reservedFunctionNames: [...sf.sql.tokenizerOptions.reservedFunctionNames, ...TOUCH] }, formatOptions: { ...sf.sql.formatOptions, alwaysDenseOperators: ['::', ':', DOTS] } }, (o) => ({ operators: [DOTS, '%', '&', '|', '^', '~', '<<', '>>', '||', '::', '->>', '->', '#>>', '#>', '@>', '<@', '&&', '==', '~*', '!~', '!~*', ':=', ':', '<->', '<#>', '<=>', '~~', '~~*', '!~~', '!~~*', '-|-', '&<', '&>', '|/', '||/', '<<|', '|>>', '#-', '@?', '|>'], identTypes: [...o.identTypes, { regex: '(?<![\\w\\])])\\[[A-Za-z_][^\\]\\n]*\\]' }], extraParens: ['[]'], variableTypes: [{ regex: '@@\\w+' }], paramTypes: { positional: true, named: ['@'], numbered: ['$'] } })),
  postgresql: sf.postgresql, mysql: extend(sf.mysql, () => ({ paramTypes: { custom: [USER] } })), sqlite: sf.sqlite,
  plsql: extend({ ...sf.plsql, formatOptions: { ...sf.plsql.formatOptions, alwaysDenseOperators: ['@', DOTS] } }, (o) => ({ operators: [DOTS, ...(o.operators ?? [])] })),
  trino: sf.trino, duckdb: sf.duckdb,
  mariadb: extend(sf.mariadb, (o) => ({ paramTypes: { custom: [USER] }, reservedFunctionNames: [...o.reservedFunctionNames, ...TOUCH], stringTypes: [{ quote: "''-qq-bs", prefixes: ['N'], requirePrefix: true }, ...o.stringTypes] })), redshift: extend(sf.redshift, () => ({ stringTypes: ["''-qq-bs"] })),
  // @stage/path/ names files.
  snowflake: extend(sf.snowflake, (o) => ({ ...bytes('X')(o), variableTypes: [...(o.variableTypes ?? []), { regex: STAGE }], extraParens: ['[]', '{}'], operators: [COLON, ...(o.operators ?? [])] })), clickhouse: extend(sf.clickhouse, bytes('X', 'B')), bigquery: extend(sf.bigquery, pipes), spark: extend(sf.spark, (o) => ({ operators: [':', ...(pipes(o).operators ?? [])] })),
  // {d '2026-01-01'} is a literal in SQL Server, but {{ x }} is a template placeholder.
  // GO never reaches the formatter as an order, so there it can only be a name.
  transactsql: extend(sf.transactsql, (o) => ({ reservedClauses: o.reservedClauses.filter((w) => w !== 'GO'), stringTypes: [{ quote: "''-qq", prefixes: ['N'] }, { regex: '\\{(?![{%#])[^}]*\\}' }], variableTypes: [{ regex: '\\$\\d+(?:\\.\\d+)?' }] })), // $1.50 is money
};
const FLAT = DIALECTS.sql;
for (const l of NESTED) DIALECTS[l] = extend(DIALECTS[l], () => ({ nestedBlockComments: true }));
// #{x} would start a comment in MySQL and BigQuery, so the formatter sees a stand-in of the same length that is swapped back afterwards.
const MARK = '\u0001', holes = (lang: Lang) => [PLACEHOLDER, lang === 'clickhouse' ? BIND_CH : lang === 'postgresql' || lang === 'redshift' ? BIND_PG : lang === 'snowflake' ? BIND_SF : BIND].map((regex) => ({ regex }));
// A ? stands for a value almost everywhere: drivers such as JDBC and ODBC use it even where the database itself does not.
// In PostgreSQL and ClickHouse it is an operator. The library's own rule is off because it would cut ?1 in two.
const OPERATOR: Lang[] = ['postgresql', 'clickhouse'];
const hide = (s: string, lang: Lang) => {
  if (!s.includes(MARK)) s = s.replace(/#(?=\{[\w.,=\s]+\})/g, MARK);
  if (lang === 'snowflake') return fields(s);
  return (lang === 'plsql' || lang === 'sql') && !s.includes(DOT) ? s.replaceAll('..', DOTS) : s;
};
const show = (s: string, was: string) => { if (!was.includes(MARK)) s = s.replaceAll(MARK, '#'); if (!was.includes(COLON)) s = s.replaceAll(COLON, ':'); return was.includes(DOT) ? s : s.replaceAll(DOT, '.'); };
export interface SqlArg { sql: string; lang: Lang; keywordCase: 'preserve' | 'upper' | 'lower'; tabWidth: number; useTabs: boolean }
function one(sql: string, lang: Lang, keywordCase: SqlArg['keywordCase'], o: { tabWidth: number; useTabs: boolean }): string {
  const paramTypes = { positional: false, custom: [...holes(lang), ...(OPERATOR.includes(lang) ? [] : [{ regex: '\\?' }]), ...(DIALECTS[lang].tokenizerOptions.paramTypes?.custom ?? [])] };
  return applyCase(respell(sql, show(sf.formatDialect(hide(sql, lang), { dialect: lang === 'sql' && !nests(sql, lang) ? FLAT : DIALECTS[lang], ...o, linesBetweenQueries: 1, paramTypes }), sql), lang), lang, keywordCase);
}
function format({ sql, lang, keywordCase, ...o }: SqlArg): { out: string; same: boolean; ms: number } {
  const t = performance.now(), out: string[] = [];
  // Lines that belong to another database's program, such as GO in MySQL, would be joined to the SQL. Then the page must warn.
  let same = lang === 'sql' || split(sql, lang).every((p) => split(p.sql, lang, 'sql').length === 1);
  for (const p of split(sql, lang)) {
    if (p.sql.trim()) {
      try {
        const f = unline(one(p.sql, lang, keywordCase, o), lang);
        // The result must not gain a line that the client would take as an order, such as a column named go on its own line.
        // Rows of data after COPY ... FROM STDIN that were not found above would be joined.
        same &&= !/\bfrom\s+stdin\b[^;]*;\s*\S/i.test(p.sql) && sameSql(p.sql, f, lang, keywordCase !== 'preserve') && split(f, lang).length === 1;
        out.push(f);
      } catch (e) {
        // Say where the problem is in the whole script, not in this part.
        const before = sql.slice(0, p.at).split('\n');
        throw new Error(show((e as Error).message, sql).replace(/at line (\d+) column (\d+)/, (_, l, c) => `at line ${Number(l) + before.length - 1} column ${Number(c) + (l === '1' ? before[before.length - 1].length : 0)}`));
      }
    }
    if (p.end) out.push(p.end);
  }
  return { out: out.join('\n'), same, ms: performance.now() - t };
}
serve({
  format,
  /** Other dialects that can format this text and pass the check. */
  others(a: SqlArg): Lang[] {
    return (Object.keys(DIALECTS) as Lang[]).filter((lang) => { try { return lang !== a.lang && format({ ...a, lang }).same; } catch { return false; } });
  },
});
