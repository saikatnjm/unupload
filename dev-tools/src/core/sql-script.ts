// Some lines in a script are orders to the program that runs it, not SQL: GO and :setvar (SQL Server), a lone / and SET ECHO (Oracle), DELIMITER (MySQL), \d (psql).
// They only work on a line of their own, so a script is cut there and each part is formatted alone.
import { type Lang, type Token, nests, scan } from './sql-check.ts';

/** `at` is where the part starts in the script. `end` is the line or delimiter that follows it, kept as written. */
export interface Part { sql: string; at: number; end: string }
const EOL = '[ \\t]*(?=\\r?\\n|$)', STATEMENT = '(?:select|with|create|alter|drop|insert|update|delete|merge|begin|declare|grant|revoke|comment|commit|exec|execute|set|prompt|spool|show|truncate|call|exit|quit|rename|analyze|purge|whenever|rem|define|column|delimiter|go)\\b|--|\\/\\*|@';
const line = (s: string) => new RegExp(`[ \\t]*(?:${s})`, 'iy');
const GO = line(`go(?:[ \\t]+\\d+)?[ \\t]*;?[ \\t]*(?:--[^\\r\\n]*)?${EOL}`), SLASH = line(`\\/${EOL}`), LONE = line(`\\/${EOL}(?=\\s*(?:$|${STATEMENT}))`), DELIMITER = line('delimiter[ \\t]+(?!as\\b|[\'"])(\\S+)[^\\r\\n]*');
// These count only where a statement could start.
const SQLCMD = line(`:(?:setvar|connect|on[ \\t]+error|out|error|r)[ \\t]+(?!:?=)[^\\r\\n]*`);
const OPTIONS = 'serverout(?:put)?|def(?:ine)?|echo|feed(?:back)?|head(?:ing)?|headsep|lines(?:ize)?|pages(?:ize)?|ver(?:ify)?|term(?:out)?|timing|trim(?:s|spool|out)?|auto(?:commit|trace)|sqlbl(?:anklines)?|sqlprompt|scan|esc(?:ape)?|long(?:chunksize)?|colsep|wrap|newpage|underline|arraysize|tab';
// The first group means nothing in any other database, so it also counts in Standard SQL.
const CLEAR = `set[ \\t]+(?:${OPTIONS})(?=[ \\t;])(?![ \\t]*[=.(,])|spool[ \\t]|prompt\\b|whenever[ \\t]+(?:sql|os)error\\b`, ORDER = line(`(?:${CLEAR})[^\\r\\n]*`);
const SQLPLUS = line(`(?:${CLEAR}|set[ \\t]+(?!(?:role|transaction|constraints?)\\b)\\w+(?![ \\t]*[=.(,])|conn(?:ect)?[ \\t]|show[ \\t]+err(?:ors)?\\b|exec[ \\t]|rem(?:ark)?(?=\\s)|@@?[\\w./\\\\&]|undef(?:ine)?[ \\t]|def(?:ine)?[ \\t]+\\w+[ \\t]*=|col(?:umn)?[ \\t]+\\w+[ \\t]+(?:for|format|heading|new_value|noprint)\\b|var(?:iable)?[ \\t]+\\w+[ \\t]+\\w|accept[ \\t]+\\w+[ \\t])[^\\r\\n]*(?:(?<=-)\\r?\\n[^\\r\\n]*)*`);
// The mysql program reads USE and SOURCE itself, so a name may hold a hyphen there.
const MYSQL = line(`(?:use[ \\t]+(?=[^\\s;]*-)[^\\s;]+[ \\t]*;?${EOL}|source[ \\t]+[^\\s=][^\\r\\n]*)`), SPARK = line(`(?:set[ \\t]+[\\w.:-]+[ \\t]*=[^\\r\\n;]*;?${EOL}|add[ \\t]+(?:jar|file|archive)s?[ \\t][^\\r\\n]*)`);
// In psql a line that starts with a backslash is a command. The rows after COPY ... FROM STDIN are data, up to a line with \. in it.
const PSQL = line('\\\\[a-z?!][^\\r\\n]*'), COPY = line('copy\\b[^;]*?\\bfrom\\s+stdin\\b[^;]*;[^\\n]*(?:\\n|$)'), DATA_END = /^\\\.[ \t]*(?=\r?$)/gm;
const ANY: Partial<Record<Lang, RegExp[]>> = { transactsql: [GO], plsql: [SLASH], mysql: [], mariadb: [], postgresql: [PSQL], redshift: [PSQL], sql: [GO, LONE, PSQL] }, START: Partial<Record<Lang, RegExp[]>> = { transactsql: [SQLCMD], plsql: [SQLPLUS], mysql: [DELIMITER, MYSQL], mariadb: [DELIMITER, MYSQL], spark: [SPARK], postgresql: [COPY], redshift: [COPY], sql: [COPY, DELIMITER, SQLCMD, ORDER] };
const MAY = /^[ \t]*(?:go\b|\\|copy\b|\/[ \t]*\r?$|delimiter\b|:|@|set\b|spool|prompt|whenever|show|exec\b|rem|undef|def|col|conn|var|accept|use|source|add)/im;

/** `rules` says whose lines to look for; `lang` says how text and comments are written. */
export function split(sql: string, lang: Lang, rules: Lang = lang): Part[] {
  const any = ANY[rules] ?? [], start = START[rules] ?? [];
  if (!(any.length + start.length) || !MAY.test(sql)) return [{ sql, at: 0, end: '' }];
  const out: Part[] = [], nest = nests(sql, lang);
  // Text, quoted names and comments, read a few at a time. `upto` is how far they have been read.
  let list: Token[] = [], upto = 0, from = 0, delim = ';', s = 0, last = ''; // last: the character before this place, without spaces and comments
  const near = (i: number): Token | undefined => {
    for (;;) {
      while (s < list.length && list[s].end <= i) s++;
      if (s < list.length || upto > i || upto >= sql.length) return list[s];
      const got = scan(sql, lang, nest, upto, 64);
      upto = got.length ? got[got.length - 1].end : sql.length; s = 0;
      list = got.filter((t) => t.note || /^(?:[nq]{1,2}')|^['"`]|^\[./i.test(t.text));
    }
  };
  const cut = (i: number, end: string, next: number) => { out.push({ sql: sql.slice(from, i), at: from, end }); from = next; last = ''; };
  const at = (r: RegExp, i: number) => { r.lastIndex = i; return r.exec(sql); };
  for (let i = 0; i < sql.length;) {
    if (i === 0 || sql[i - 1] === '\n') {
      const t = near(i);
      if (!t || t.at >= i) {
        let m: RegExpExecArray | null = null;
        for (const r of any) m ??= at(r, i);
        if (!last || last === ';') for (const r of start) m ??= at(r, i);
        if (m) {
          let next = i + m[0].length;
          if (/^\s*copy/i.test(m[0])) { DATA_END.lastIndex = next; const e = DATA_END.exec(sql); next = e ? e.index + e[0].length : sql.length; cut(i, sql.slice(i, next).replace(/^\s+|[\r\n]+$/g, ''), next); }
          else cut(i, m[0].trim(), next);
          if (/^\s*delimiter/i.test(m[0])) delim = m[1];
          // Read again from here: an apostrophe in such a line, as in PROMPT Don't stop, does not open a text.
          list = []; s = 0; upto = next;
          i = next; continue;
        }
      }
    }
    const t = near(i);
    if (t && t.at <= i) { if (!t.note) last = "'"; i = t.end; continue; }
    if (delim !== ';' && sql.startsWith(delim, i)) { cut(i, delim, i + delim.length); i += delim.length; continue; }
    if (!/\s/.test(sql[i])) last = sql[i];
    i++;
  }
  cut(sql.length, '', sql.length);
  return out;
}
/** Puts a line that a client would take as an order, such as a column named go alone on its line, back on the line before it. */
export function unline(sql: string, lang: Lang): string {
  const parts = split(sql, lang);
  return parts.length < 2 ? sql : parts.map((p) => p.sql.replace(/\s+$/, '') + (p.end && ' ' + p.end)).join('');
}
