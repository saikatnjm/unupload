import assert from 'node:assert/strict';
import { test } from 'node:test';

// The worker as the page uses it: the formatter, our placeholder rules and the final check together.
let last: any;
(globalThis as any).self = { postMessage: (m: unknown) => { last = m; } };
const ready = import('../src/client/sql.worker.ts');
const LANGS = ['sql', 'postgresql', 'mysql', 'mariadb', 'sqlite', 'transactsql', 'plsql', 'bigquery', 'snowflake', 'redshift', 'spark', 'trino', 'duckdb', 'clickhouse'];
async function run(sql: string, lang: string, keywordCase = 'upper'): Promise<string> {
  await ready; await (globalThis as any).self.onmessage({ data: { id: 1, op: 'format', arg: { sql, lang, keywordCase, tabWidth: 2, useTabs: false } } });
  if (last.error) throw new Error(`${lang}: ${last.error}`);
  assert.equal(last.result.same, true, `${lang}: ${last.result.out}`);
  return last.result.out.replace(/\s+/g, ' ');
}
test('bind names and template placeholders work in every dialect', async () => {
  for (const l of LANGS) {
    assert.equal(await run('select * from t where id=:id and c = :from', l), 'SELECT * FROM t WHERE id = :id AND c = :from');
    assert.equal(await run('select * from t where id = #{id} and b in (#{list, jdbcType=INT})', l), 'SELECT * FROM t WHERE id = #{id} AND b IN (#{list, jdbcType=INT})');
    assert.equal(await run("select a from {{ ref('x') }} where b = ${from} and c = %(end)s and d = %s", l), "SELECT a FROM {{ ref('x') }} WHERE b = ${from} AND c = %(end)s AND d = %s");
  }
});
test('numbered ?1 stays whole, except in ClickHouse, where a?1:0 is a choice', async () => { assert.match(await run('select a?1:0 from t', 'clickhouse'), /a \? 1/); for (const l of LANGS) if (l !== 'clickhouse') assert.equal(await run('select a from t where b=?1 and c>?23', l), 'SELECT a FROM t WHERE b = ?1 AND c > ?23'); });
test('casts, slices and paths are not taken for bind names', async () => {
  assert.equal(await run('select a::int, b[1:n] from t', 'postgresql'), 'SELECT a::int, b[1:n] FROM t');
  assert.equal(await run('select src:customer.name::string from t', 'snowflake'), 'SELECT src:customer.name::string FROM t');
  assert.match(await run("select {d '2026-01-01'}, N'x' from [a b]", 'transactsql'), /\{d '2026-01-01'\}, N'x' FROM \[a b\]/);
});
test('an error after a placeholder names the right column', async () => {
  await assert.rejects(run('select a from t where a = #{id} )', 'mysql'), /column 33/);
});
test('strings, quoted names and comments keep their case in every dialect', async () => {
  for (const [l, sql, part] of [
    ['bigquery', 'select """{"in": 1, "from": 2}""" from t', '"""{"in": 1, "from": 2}"""'], ['bigquery', "select '''it's from a or b''' from t", "'''it's from a or b'''"],
    ['sqlite', 'select [from], [order by] from [select]', 'SELECT [from], [order by] FROM [select]'], ['snowflake', "select a // don't join all rows from here\nfrom t", "// don't join all rows from here FROM t"],
    ['clickhouse', "select a # don't join all rows from here\nfrom t", "# don't join all rows from here FROM t"], ['transactsql', 'select 1 from #case c join ##from f on 1 = 1', 'SELECT 1 FROM #case c JOIN ##from f ON 1 = 1'], ['transactsql', 'insert into #values (a) select 1', '#values'],
  ]) assert.ok((await run(sql, l)).includes(part), `${l}: ${last.result.out}`);
});
test('names that look like keywords keep their case', async () => {
  const flat = (s: string) => s.replace(/\s+/g, '');
  for (const [l, sql, want] of [
    ['clickhouse', 'use default', 'USE default'], ['clickhouse', 'drop database default', 'DROP DATABASE default'], ['clickhouse', 'grant select on db.* to default', 'grant SELECT ON db.* to default'],
    ['clickhouse', "select x from t where like(name, 'a%') and in(x, (1, 2))", "SELECT x FROM t WHERE like(name, 'a%') AND in(x, (1, 2))"], ['clickhouse', 'select x from t where desc = 1 and `from` > 2 order by desc desc', 'SELECT x FROM t WHERE desc = 1 AND `from` > 2 ORDER BY desc DESC'],
    ['mysql', 'select x from t where offset % 10 = 0 limit 5', 'SELECT x FROM t WHERE offset % 10 = 0 LIMIT 5'], ['mysql', 'select x from t where returning = 1', 'SELECT x FROM t WHERE returning = 1'], ['postgresql', 'select 1 from t join c on conflict = c.id', 'SELECT 1 FROM t JOIN c ON conflict = c.id'],
  ]) { await run(sql, l); assert.equal(flat(last.result.out), flat(want), l); }
});
test('dialect syntax of its own', async () => {
  assert.equal(await run('select * from t where id = {id:UInt32} and d >= {from:Date} and d < {to:Date}', 'clickhouse'), 'SELECT * FROM t WHERE id = {id:UInt32} AND d >= {from:Date} AND d < {to:Date}');
  assert.match(await run('select x ? a:b from t', 'clickhouse'), /x \? a ?: ?b/); assert.match(await run('select * from t where d=$k', 'sqlite'), /d = \$k/);
  assert.match(await run('from t |> where x > 1', 'bigquery'), /\|> WHERE x > 1/); assert.match(await run("select x'ff' from t", 'snowflake'), /x'ff'/); assert.match(await run("select x'ff', b'101' from t", 'clickhouse'), /x'ff', b'101'/); assert.match(await run("select N'a'", 'mariadb'), /N'a'/);
  assert.equal(await run('select\u00a0a from t', 'postgresql'), 'SELECT a FROM t'); assert.match(await run("select date'2026-01-01'", 'postgresql'), /date '2026-01-01'/i);
  for (const l of LANGS) assert.equal(await run('select * from log_{{ day }}_x where a = 1 and ${p}in = 2', l), 'SELECT * FROM log_{{ day }}_x WHERE a = 1 AND ${p}in = 2');
});
test('types keep their spelling, ? works everywhere it is used, nested braces', async () => {
  assert.equal(await run('select cast(x as array<int64>), struct<userId string>(a) from t', 'bigquery', 'preserve').then((s) => s.replace(/\s+/g, '')), 'selectcast(xasarray<int64>),struct<userIdstring>(a)fromt');
  assert.match(await run('create table d.t (tags array<string>, a int64)', 'bigquery'), /tags array<string>/); assert.match(await run('select cast(x as Array<Int64>) from t', 'bigquery', 'lower'), /Array<Int64>/);
  for (const l of LANGS) if (l !== 'postgresql') assert.equal(await run('select x from t where a = ? and b in (?, ?)', l), 'SELECT x FROM t WHERE a = ? AND b IN (?, ?)');
  for (const l of LANGS) assert.match(await run("{{ config(meta={'a': {'b': 1}}) }} select 1 from {{ t }}", l), /^\{\{ config\(meta=\{'a': \{'b': 1\}\}\) \}\} SELECT 1 FROM \{\{ t \}\}$/);
});
test('lines for the program that runs the script stay on their own line', async () => {
  const raw = async (s: string, l: string) => { await run(s, l); return last.result.out as string; };
  assert.equal(await raw('use master\ngo\nselect 1\nGO 5\r\nselect 2\nGO -- done', 'transactsql'), 'USE master\ngo\nSELECT\n  1\nGO 5\nSELECT\n  2\nGO -- done');
  assert.equal(await raw("begin null; end;\n/\nselect a / b, '\n/\n' from dual\n/\n", 'plsql'), "begin NULL;\n\nend;\n/\nSELECT\n  a / b,\n  '\n/\n'\nFROM\n  dual\n/");
  assert.equal(await raw("DELIMITER $$\nselect '$$', 1; -- $$ no\nselect 2$$\ndelimiter ;\nselect 3;", 'mysql'), "DELIMITER $$\nSELECT\n  '$$',\n  1;\n\n-- $$ no\nSELECT\n  2\n$$\ndelimiter ;\nSELECT\n  3;");
  assert.match(await raw('delimiter //\ncreate trigger x before insert on t for each row begin set new.a = 1; end //\ndelimiter ;', 'mariadb'), /^delimiter \/\/\n[\s\S]*end\n\/\/\ndelimiter ;$/i);
  await assert.rejects(run('select 1\ngo\nselect 2\ngo\nselect )', 'transactsql'), /line 5 column 8/); await assert.rejects(run('delimiter //\nselect 1// select )//', 'mysql'), /line 2 column 19/);
});
test('Standard SQL accepts what several databases share', async () => {
  for (const [q, w] of [['select a%2, b||c, x::int, d->>1 from t', 'SELECT a % 2, b || c, x::int, d ->> 1 FROM t'], ['select [order by], a[1], b[0:2] from [dbo].[t] where x=@p and y=$1 and z=?', 'SELECT [order by], a[1], b[0:2] FROM [dbo].[t] WHERE x = @p AND y = $1 AND z = ?']]) assert.equal(await run(q, 'sql'), w);
  assert.match(await run("select t.$1 from @db.s.stage/a/b.csv.gz (file_format => f) t where a = :1", 'snowflake'), /@db\.s\.stage\/a\/b\.csv\.gz[\s\S]*= :1/); assert.match(await run("select 'it\\'s' from t", 'redshift'), /'it\\'s'/); assert.match(await run('create table t (a struct<x:int,y:string>)', 'spark'), /x: ?int/); assert.match(await run('select $1.50', 'transactsql'), /\$1\.50/);
});
test('other dialects that work are offered', async () => {
  const others = async (sql: string, lang: string) => { await ready; await (globalThis as any).self.onmessage({ data: { id: 1, op: 'others', arg: { sql, lang, keywordCase: 'preserve', tabWidth: 2, useTabs: false } } }); return last.result as string[]; };
  assert.deepEqual(await others('select )', 'sql'), []); assert.ok((await others("select a ? 'k', b @> c, d ~* 'x' from t where e = any($1)", 'mysql')).includes('postgresql')); assert.ok(!(await others('select `a` from t', 'mysql')).includes('postgresql'));
});
const full = async (sql: string, lang: string) => { await ready; await (globalThis as any).self.onmessage({ data: { id: 1, op: 'format', arg: { sql, lang, keywordCase: 'preserve', tabWidth: 2, useTabs: false } } }); return last.error ? 'ERROR' : (last.result.same ? '' : 'WARN ') + last.result.out; };
test('client lines also stay whole in Standard SQL, and other dialects warn', async () => {
  assert.equal(await full('select 1\nGO\nselect 2\nGO', 'sql'), 'select\n  1\nGO\nselect\n  2\nGO');
  assert.equal(await full('select 1 from dual\n/\nselect 2 from dual\n/', 'sql'), 'select\n  1\nfrom\n  dual\n/\nselect\n  2\nfrom\n  dual\n/'); assert.doesNotMatch(await full('select a\n/\nb from t', 'sql'), /WARN|ERROR/);
  assert.equal(await full('DELIMITER ;;\nselect 1;;\nDELIMITER ; -- back\nselect 2;', 'sql'), 'DELIMITER ;;\nselect\n  1\n;;\nDELIMITER ; -- back\nselect\n  2;'); assert.match(await full('DELIMITER //\nselect 1//\nDELIMITER ; # back\nselect 2;', 'mysql'), /\/\/\nDELIMITER ; # back\nselect/);
  for (const l of LANGS) if (!['sql', 'transactsql'].includes(l)) assert.match(await full('select 1\nGO\nselect 2\nGO', l), /^(?:WARN|ERROR)/, l);
  assert.equal(await full("set serveroutput on size 1000\nset define off;\nprompt Don't stop\nwhenever sqlerror exit 1\nspool out.txt\nbegin null; end;\n/\nshow errors\n@@next.sql", 'plsql'), "set serveroutput on size 1000\nset define off;\nprompt Don't stop\nwhenever sqlerror exit 1\nspool out.txt\nbegin null;\n\nend;\n/\nshow errors\n@@next.sql");
  assert.match(await full('update t\nset long = 1', 'plsql'), /^update t\nset\n  long = 1$/); assert.match(await full('set transaction read only;', 'plsql'), /^set\s+transaction read only;$/); assert.equal(await full(':setvar db "x"\n:setvar t "y"\nselect 1', 'transactsql'), ':setvar db "x"\n:setvar t "y"\nselect\n  1');
});
test('a space that may change the meaning is reported', async () => {
  for (const op of ['<->', '<#>', '~~', '!~~', '~~*', '-|-', '<<|', '&<', '&>', '|/']) for (const l of LANGS) { const r = await full(`select a from t order by b ${op} c`, l); assert.ok(/^(?:WARN|ERROR)/.test(r) || r.includes(` ${op} `), `${l} ${op} ${r}`); if (l === 'sql') assert.ok(r.includes(op), r); }
  for (const l of LANGS) if (l !== 'bigquery') assert.match(await full('select * from my-project.ds.t', l), /^(?:WARN|ERROR)/, l);
  assert.doesNotMatch(await full('select * from my-project.ds.t', 'bigquery'), /WARN|ERROR/);
  for (const l of LANGS) { const r = await full('select a from t where id = %d and b in (%d, %f) limit %d', l); assert.match(r, /^select[\s\S]*= %d[\s\S]*\(%d, %f\)[\s\S]*limit\s+%d$/, l); }
  for (const l of LANGS) for (const q of ['select a-b, a -b, x=-1, y<-1, z*-1, extract(day from a-b), count(*)-1 from t where a&b=c and d=~e', 'select -a, a+-b, t.*, a/b*c, (a-b)*2 from t where x>=-1 and y=?']) { const r = await full(q, l); assert.doesNotMatch(r, /^WARN/, `${l} ${r}`); }
  assert.doesNotMatch(await full('select a%b, a %d, c%2 from t', 'mysql'), /WARN|ERROR/);
});
test('stage paths and nested comments', async () => {
  for (const p of ['@stage/{{ ds }}/x.csv', '@stage/dt={{ ds }}/x.csv', '@stage/out/${run_id}/', '@db.{{ s }}.stg/a/b', '@stage/a+b/c.csv', '@s/été/b', '@"DB"."S"."STG"/a', '@~/x', '@%t/x']) { const r = await full(`copy into t from ${p} file_format = (type = csv)`, 'snowflake'); assert.ok(!/^(?:WARN|ERROR)/.test(r) && r.includes(p), r); }
  for (const l of ['sql', 'redshift', 'spark', 'clickhouse', 'postgresql']) assert.equal(await full('/*\nselect a /* key */, b from t\n*/\nselect 1', l), '/*\nselect a /* key */, b from t\n*/\nselect\n  1', l);
});
test('exec is SQL outside Oracle scripts', async () => { for (const l of ['sql', 'transactsql']) assert.match(await full('exec p @a = 1,\n  @b = 2\ngo', l), /^exec p\s+@a = 1,\s+@b = 2\ngo$/i, l); });
test('second round: loops, ?? names, functions, table names, Oracle lines', async () => {
  assert.match(await full('begin for i in 1..10 loop null; end loop; for j in 1..v.count loop null; end loop; for k in 1 .. n loop null; end loop; end;\n/', 'plsql'), /^begin[\s\S]*1\.\.10\s[\s\S]*1\.\.v\.count\s[\s\S]*1\.\.n\s/);
  for (const l of LANGS) assert.doesNotMatch(await full('select x from t where a between 1..10', l), /^(?!WARN|ERROR)[\s\S]*1\. \.10/, l);
  for (const l of ['mysql', 'sql']) assert.match(await full('select ?? from ?? where id = ?', l), /^select\s+\?\?\s+from\s+\?\?\s+where\s+id = \?$/); assert.match(await full("select data ?? 'k', b ??| array['x'] from t", 'postgresql'), /^select[\s\S]*data \?\? 'k'[\s\S]*b \?\?\| array/);
  for (const l of ['sql', 'mysql', 'mariadb']) assert.match(await full('select sysdate(), now(), group_concat(a) from t where d>date_sub(now(),interval 7 day)', l), /^select\s+sysdate\(\),\s+now\(\),\s+group_concat\(a\)[\s\S]*date_sub\(now\(\)/);
  for (const q of ['create table if not exists my-project.d.t (a int)', 'drop table if exists my-project.d.t', 'select 1 from a, my-project.d.t', 'merge into d.t using my-project.d.s on a=b when matched then delete', 'create schema my-project.d', 'call my-project.d.p(1)', 'select my-project.d.f(x)']) assert.match(await full(q, 'sql'), /^(?:WARN|ERROR)/, q);
  for (const [l, q] of [['redshift', "copy t from 's3://b/k' iam_role 'arn'\ndelimiter ','\nignoreheader 1;"], ['sql', "copy t from 's3://b/k'\ndelimiter ','\nignoreheader 1;"], ['mysql', 'grant select on db.* to u@localhost'], ['mariadb', 'drop user u@localhost'], ['postgresql', 'select 1 from t where a is distinct from b-c'], ['plsql', 'begin\n a := 1;\n :out := 5;\n :error := 1;\nend;\n/'], ['sql', '/* see src/*.sql */\nselect 1;'], ['sql', 'select a, b-c, (d-e)*f from t, u where g-h>1 order by i-j'], ['sql', 'select a from t where b Between %d And %d and c = %(id)d']]) assert.doesNotMatch(await full(q, l), /^(?:WARN|ERROR)/, q);
  assert.equal(await full("set markup csv on\nset time on\nconn scott/tiger@db\nprompt a -\n b  c\nselect 1 from dual;", 'plsql'), "set markup csv on\nset time on\nconn scott/tiger@db\nprompt a -\n b  c\nselect\n  1\nfrom\n  dual;");
  assert.equal(await full('create table t(a int)\n/\ntruncate table t\n/\n@next.sql', 'sql').then((s) => s.replace(/\s*\n\s*/g, '|')), 'create table t (a int)|/|truncate table t|/|@next.sql');
  for (const l of LANGS) for (const q of ['select <x> from t', 'select a from t where b = &&id', "select U&'d' from t"]) { const r = await full(q, l); assert.ok(/^(?:WARN|ERROR)/.test(r) || /<x>|&&id|U&'d'/.test(r), `${l} ${r}`); }
});
test('many lines with an apostrophe stay quick', async () => { const t = performance.now(); assert.doesNotMatch(await full("prompt don't stop\n".repeat(4000) + 'select 1 from dual;', 'plsql'), /^(?:WARN|ERROR)/); assert.ok(performance.now() - t < 6000); });
test('third round: USE, SOURCE, SET lines, :1 and subtractions', async () => {
  for (const l of ['mysql', 'mariadb']) assert.equal(await full('use my-db;\nsource /home/me/dump.sql\nselect 1;\nuse shop;', l), 'use my-db;\nsource /home/me/dump.sql\nselect\n  1;\n\nuse shop;');
  assert.match(await full('use my-db;', 'sql'), /^WARN/); assert.equal(await full('set hivevar:d=2026-01-01;\nadd jar /tmp/x.jar;\nselect 1;', 'spark'), 'set hivevar:d=2026-01-01;\nadd jar /tmp/x.jar;\nselect\n  1;');
  for (const l of LANGS) if (l !== 'clickhouse') assert.match(await full('insert into t(a,b) values(:1,:2)', l), /^insert[\s\S]*\(:1, :2\)$/, l);
  assert.doesNotMatch(await full("select {'a':1}, x[1:2] from t", 'duckdb'), /^(?:WARN|ERROR)/);
  for (const [l, q] of [['transactsql', 'select dbo.Orders.Total-dbo.Orders.Paid as due from dbo.Orders'], ['sql', 'select dbo.o.t-dbo.o.p from t'], ['mysql', 'select a from t where a=1&&!b'], ['postgresql', 'delete from t returning id,total-paid'], ['postgresql', 'select extract(day from a-b), c-d from t']]) assert.doesNotMatch(await full(q, l), /^(?:WARN|ERROR)/, q);
});
test('thousands of subtractions stay quick', async () => { const t = performance.now(); assert.doesNotMatch(await full('select ' + 'qty-ret, '.repeat(5000) + 'c from t', 'postgresql'), /^(?:WARN|ERROR)/); assert.ok(performance.now() - t < 8000); });
test('a column named go, Oracle links, Snowflake objects and psql commands', async () => {
  for (const l of ['transactsql', 'sql']) { assert.equal(await full('select go from t', l), 'select go\nfrom\n  t'); assert.equal(await full('select a, go, b from t order by go', l), 'select\n  a,\n  go,\n  b\nfrom\n  t\norder by go'); }
  assert.equal(await full('select 1 -- x\n, go from t\ngo\nselect 2', 'transactsql'), 'select\n  1 -- x\n, go\nfrom\n  t\ngo\nselect\n  2');
  for (const q of ['select * from emp @db', 'select * from emp@db', 'select * from emp @ db']) assert.equal(await full(q, 'plsql'), 'select\n  *\nfrom\n  emp@db');
  assert.equal(await full("select {'a':1}:a.b, x:c, :id, {'a': :id, 'b':col, 'c':{'d':null}} from t", 'snowflake'), "select\n  {'a' : 1}:a.b,\n  x:c,\n  :id,\n  {'a' : :id, 'b' : col, 'c' : {'d' : null}}\nfrom\n  t");
  for (const l of ['postgresql', 'redshift']) assert.equal(await full("\\set d '2026'\n\\echo don't  stop\nselect a from t where d=:'d' and b = :\"c\"\n\\gexec\n\\d t", l), "\\set d '2026'\n\\echo don't  stop\nselect\n  a\nfrom\n  t\nwhere\n  d = :'d'\n  and b = :\"c\"\n\\gexec\n\\d t");
  for (const l of LANGS) assert.match(await full("\\d  t\nselect 1", l), ['sql', 'postgresql', 'redshift'].includes(l) ? /^\\d {2}t\nselect\n {2}1$/ : /^(?:WARN|ERROR)/, l);
});
test('rows after COPY ... FROM STDIN are data and stay as they are', async () => {
  const data = "1\tit's   x\n\\N\t \n\\.";
  for (const l of ['sql', 'postgresql', 'redshift']) {
    assert.equal(await full(`set x = 1;\ncopy t (a, b) from stdin with (delimiter ';');\r\n${data}\nselect   1;`, l), `set\n  x = 1;\ncopy t (a, b) from stdin with (delimiter ';');\r\n${data}\nselect\n  1;`);
    assert.equal(await full('copy t from stdin;\n1  2\n3\t', l), 'copy t from stdin;\n1  2\n3\t'); assert.match(await full('begin; copy t from stdin;\n1   2\n', l), /^(?:WARN|ERROR)/);
  }
  assert.match(await full('copy t from stdin;\n1   2\n', 'mysql'), /^(?:WARN|ERROR)/);
  const t = performance.now(), rows = '1\tabc def\n'.repeat(300000); assert.ok((await full(`copy t from stdin;\n${rows}\\.\nselect 1;`, 'postgresql')).startsWith(`copy t from stdin;\n${rows}\\.\nselect`)); assert.ok(performance.now() - t < 6000);
});
