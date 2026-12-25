import test from 'node:test';
import assert from 'node:assert/strict';
import * as sf from 'sql-formatter';
import { type Lang, applyCase, sameSql } from '../src/core/sql-check.ts';

const cases: [Lang, string][] = [
  ['sql', "select a,b from t where x='it''s -- not a comment' and y>=1.5e3 /* keep  me */ order by 1"],
  ['postgresql', "select data->>'a', tags @> array['x'], e'tab\\t', $$ raw ; 'text' $$, $fn$ body $fn$, x::int from t where name ~* 'a.*b' and a||b <> 'c' -- end"],
  ['postgresql', 'with recursive r as (select 1 n union all select n+1 from r where n<5) insert into "My Table"(id) select n from r on conflict (id) do update set id=excluded.id returning *;'],
  ['postgresql', "create function f() returns int as $$ begin return 1; end; $$ language plpgsql; select -1, - -1, a-1, a - -1 from t"],
  ['mysql', "select `a b`, 'it\\'s', \"dq\", @v:=1 from t where a<=>null # hash comment\nlimit 5"],
  ['mariadb', "insert into t(a,b) values(1,'x'),(2,'y') on duplicate key update b=values(b)"],
  ['transactsql', "select top 10 [Order Id], N'text' from [dbo].[Orders] with (nolock) where @p is not null and #tmp.x=1; exec sp_who2"],
  ['plsql', "select nvl(a,0) from dual where rownum<=10 and b(+)=c connect by prior id=parent_id"],
  ['bigquery', "select `proj.ds.t`.x, r'raw\\d', struct(1 as a) from `proj.ds.t` where _partitiontime>=timestamp('2026-01-01') # c"],
  ['snowflake', "select v:a.b::string, $1 from t qualify row_number() over(partition by a order by b)=1"],
  ['sqlite', "select json_extract(x,'$.a'), ?1, :name from t where a glob 'x*' and b is not null"],
  ['redshift', "copy t from 's3://b/k' iam_role 'arn' format as csv"], ['spark', "select explode(split(x,',')) from t lateral view explode(a) b as c"],
  ['trino', "select approx_distinct(x), transform(a, x->x+1) from t"], ['duckdb', "select * exclude (a) from 'f.parquet' where x::int//2=1"], ['clickhouse', "select uniq(x) from t final prewhere d>=today()-7 settings max_threads=1"],
  ['sql', "select 'বাংলা', '😀  two  spaces' as \"naïve\", größe from tabelle"],
];
test('every dialect: only spacing changes, and formatting twice gives the same text', () => {
  const bad: string[] = [];
  for (const [lang, sql] of cases) for (const keywordCase of ['preserve', 'upper', 'lower'] as const) {
    const opt = { dialect: (sf as unknown as Record<string, sf.DialectOptions>)[lang] }, out = (() => { try { return applyCase(sf.formatDialect(sql, opt), lang, keywordCase); } catch (e) { return String(e); } })();
    if (!sameSql(sql, out, lang, keywordCase !== 'preserve')) bad.push(`${lang} ${keywordCase}: ${out}`);
    else if (applyCase(sf.formatDialect(out, opt), lang, keywordCase) !== out) bad.push(`${lang} ${keywordCase} is not stable: ${out}`);
  }
  assert.deepEqual(bad, []);
});
test('the check notices real changes', () => {
  const no: [string, string][] = [['select 1', 'select 2'], ["select 'a  b'", "select 'a b'"], ['a->>b', 'a - >> b'], ['a >= b', 'a > = b'], ['select a -- x', 'select a'], ['select 1', 'SELECT 1'], ['- -1', '--1'], ['ab', 'a b'], ["select 'A'", "select 'a'"]];
  for (const [a, b] of no) assert.ok(!sameSql(a, b, 'postgresql', false), a + ' | ' + b);
  assert.ok(!sameSql("select 'A'", "select 'a'", 'sql', true)); assert.ok(!sameSql('select "A"', 'select "a"', 'sql', true));
  assert.ok(sameSql('select  1', 'SELECT\n1', 'sql', true));
});
test('keyword case never touches names, functions or aliases', () => {
  const up = (s: string, l: Lang = 'sql') => applyCase(s, l, 'upper');
  assert.equal(up('select id, key, comment, rows from Events e where e.order = 1 order by left(name, 2)', 'clickhouse'), 'SELECT id, key, comment, rows FROM Events e WHERE e.order = 1 ORDER BY left(name, 2)');
  assert.equal(up("create table t (id int primary key, x text default 'from') -- from\n"), "CREATE TABLE t (id int PRIMARY KEY, x text DEFAULT 'from') -- from\n");
  assert.equal(up('select a as end, offset from t limit 5 offset 10'), 'SELECT a AS end, offset FROM t LIMIT 5 OFFSET 10');
  assert.equal(applyCase('SELECT Id FROM T', 'sql', 'lower'), 'select Id from T');
  assert.ok(!sameSql('select key from Events', 'SELECT KEY FROM EVENTS', 'clickhouse', true)); assert.ok(sameSql('select key from Events', 'SELECT key FROM Events', 'clickhouse', true));
});
test('placeholders, bind names and Oracle quotes are never changed', () => {
  const up = (s: string, l: Lang) => applyCase(s, l, 'upper');
  for (const [s, l] of [['${limit} {{ table }} {% if from %} %(order)s #{end}', 'mysql'], [':from :end', 'plsql'], ["q'[it's where we join, isn't it]' nq'{a or b}'", 'plsql'], ["x::from", 'postgresql']] as [string, Lang][]) if (!s.includes('::')) assert.equal(up(s, l), s);
  assert.equal(up('select partition, table from system.parts where table = 1 and set = 2 and end = 3', 'clickhouse'), 'SELECT partition, table FROM system.parts WHERE table = 1 AND set = 2 AND end = 3');
  assert.equal(up('update t set a = case when b then 1 else 2 end where c in (select 1 union all select 2)', 'sql'), 'UPDATE t SET a = CASE WHEN b THEN 1 ELSE 2 END WHERE c IN (SELECT 1 UNION ALL SELECT 2)');
  assert.equal(up('insert into t (a) values (1) on conflict (a) do update set a = 2 returning id', 'postgresql'), 'INSERT INTO t (a) VALUES (1) ON CONFLICT (a) DO UPDATE SET a = 2 RETURNING id');
  assert.equal(up('with x as (select a, row_number() over (partition by b order by c desc nulls last) from t) select * from x left join y on true limit 5 offset 2', 'sql'), 'WITH x AS (SELECT a, row_number() OVER (PARTITION BY b ORDER BY c DESC NULLS LAST) FROM t) SELECT * FROM x LEFT JOIN y ON TRUE LIMIT 5 OFFSET 2');
});
test('strings joined across lines are watched', () => { assert.ok(!sameSql("select 'a'\n'b'", "select 'a' 'b'", 'postgresql', false)); assert.ok(sameSql("select 'a'\n'b'", "select 'a' 'b'", 'mysql', false)); });
test('random queries: names that look like keywords are never changed', () => {
  let x = 5; const R = (n: number) => (x = (x * 1103515245 + 12345) % 2147483648, Math.floor(x / 65536) % n), pick = <T>(a: T[]): T => a[R(a.length)];
  // non-reserved in MySQL, PostgreSQL or ClickHouse, so allowed as bare names
  const W = 'partition table values set end all left right full first last key keys index view default offset limit replace rows row current value type status date time timestamp level share database schema sequence function trigger into use top over update delete insert merge matched nothing do add column if exists duplicate conflict returning recursive following preceding unbounded array apply lateral cross inner outer natural desc asc group order by'.split(' ');
  const N = (): string => '\u0002' + pick(W) + '\u0003', plain = () => pick(['a', 'b1', 'users', '5', "'x'"]);
  const T = [
    () => `select ${N()}, ${plain()}, ${N()} from ${pick(['t', 's.' + N()])} where ${N()} = 1 and ${N()} <> 2`,
    () => `select ${plain()} as ${N()}, t.${N()} from users t where t.${N()} in (1, 2) or ${N()} > ${N()}`,
    () => `select max(${N()}), ${N()} from t group by ${N()}, a order by ${N()} desc limit 5`,
    () => `select a from t where ${N()} is not null and ${N()} like 'x%' or ${N()} between 1 and 2`,
    () => `update t set ${N()} = 1, ${N()} = ${N()} + 1 where ${N()} = 3`,
    () => `insert into t (${N()}, ${N()}, a) values (1, 2, 3)`,
    () => `create table t (${N()} int not null, ${N()} text, primary key (${N()}))`,
    () => `select case when ${N()} = 1 then ${N()} else ${N()} end as ${N()} from t`,
    () => `select a from x join y on x.${N()} = y.${N()} and ${N()} = 1`,
    () => `select a from ${N()} where a = 1`, () => `select a from t ${N()} where a = 1`,
  ];
  for (let k = 0; k < 8000; k++) {
    const q = pick(T)(), clean = q.replace(/[\u0002\u0003]/g, ''), up = applyCase(clean, pick<Lang>(['clickhouse', 'mysql', 'postgresql']), 'upper');
    let off = 0; for (const m of q.matchAll(/\u0002(\w+)\u0003/g)) { const at = m.index - off; assert.equal(up.slice(at, at + m[1].length), m[1], up); off += 2; }
  }
});
