import { NAME, REPO, TAGLINE } from '../site.ts';
import { type Page, TOOLS, ferry } from './layout.ts';

const promise = '<p class="promise">Your text stays in this browser tab. <a href="/dev/privacy">Check it yourself</a></p>';
const seg = (name: string, legend: string, items: [string, string][]) => `<fieldset class="seg"><legend class="sr">${legend}</legend>${items.map(([v, t], i) => `<label><input type="radio" name="${name}" value="${v}"${i ? '' : ' checked'}><span>${t}</span></label>`).join('')}</fieldset>`;
const opt = (items: [string, string][]) => items.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
const INDENT = opt([['2', '2 spaces'], ['4', '4 spaces'], ['tab', 'Tab']]);
const source = (what: string, ph: string, file: boolean) => `<section class="pane" id="drop" aria-label="Input">
<div class="bar"><label class="name" for="in">${what}</label><span class="grow"></span>${file ? '<button type="button" id="open">Open file</button><input type="file" id="file" hidden>' : ''}<button type="button" id="sample">Example</button><button type="button" id="clear">Clear</button></div>
<textarea id="in" wrap="off" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" data-gramm="false" placeholder="${ph}"></textarea>${file ? '\n<div id="held" hidden><strong></strong><p>Large text is kept in memory instead of the text box, so the page stays fast.</p></div>' : ''}
</section>`;

const json: Page = {
  path: '/dev/json-formatter', wide: true, script: 'json', h1: 'JSON formatter and viewer', title: 'JSON formatter, validator and viewer',
  description: 'Format, validate, minify and browse JSON in your browser. Big numbers and repeated keys are never changed, and nothing you paste is sent anywhere.',
  body: `${promise}
<div class="work">
${source('Your JSON', 'Paste JSON here, or drop a file anywhere on the page', true)}
<section class="pane" aria-label="Result">
<div class="bar">${seg('view', 'View', [['text', 'Formatted'], ['tree', 'Tree'], ['min', 'Minified']])}<span class="grow"></span><button type="button" id="copy" class="main" data-need>Copy</button><button type="button" id="download" data-need>Download</button></div>
<div class="bar sub treeonly"><input type="search" id="find" placeholder="Search" aria-label="Search keys and values" autocomplete="off" spellcheck="false"><span class="duo"><button type="button" id="prev" data-need aria-label="Previous match" class="ico">↑</button><button type="button" id="next" data-need aria-label="Next match" class="ico">↓</button></span><label class="tick"><input type="checkbox" id="case">Match case</label><span id="hits" role="status"></span><span class="grow"></span><label class="tick"><input type="checkbox" id="sort">Sort keys</label><label class="pick"><span class="sr">Indent</span><select id="indent">${INDENT}</select></label><span class="duo"><button type="button" id="expand" data-need title="Unfold everything">Unfold</button><button type="button" id="collapse" data-need title="Fold everything">Fold</button></span></div>
<p id="status" role="status"></p>
<div id="msg" aria-live="polite"></div>
<div id="tree" role="tree" tabindex="0" aria-label="JSON content"></div>
<pre id="mini" tabindex="0" role="region" aria-label="Minified JSON" hidden></pre>
<div class="bar path" id="pathbar"><select id="style" aria-label="Path style">${opt([['jsonpath', 'JSONPath'], ['js', 'JavaScript'], ['jq', 'jq'], ['pointer', 'JSON Pointer']])}</select><code id="path"></code><button type="button" id="copypath">Copy path</button><button type="button" id="copyvalue">Copy value</button></div>
</section>
</div>
${ferry('Need to send this JSON as a request? Try', ', a free, open-source, self-hosted API client.')}
<div class="help">
<h2>What it keeps exactly as you wrote it</h2>
<p>Many formatters read your JSON into JavaScript and write it out again. That turns <code>12345678901234567890</code> into <code>12345678901234567000</code>, <code>1.0</code> into <code>1</code>, and drops repeated keys. This one only moves the spaces between the parts. It also tells you about numbers that JavaScript would change and keys that appear twice.</p>
<h2>When the JSON is broken</h2>
<p>You get the line and column of the first problem, the text around it, and what to do. It recognises common causes: extra commas, single or curly quotes, comments, unquoted keys, Python values, JSON Lines files and invisible characters from web pages.</p>
<h2>JSON Lines and sorting</h2>
<p>If your text has one JSON value per line, you can read the lines as one list with a click. "Sort keys" puts the keys of every object in A to Z order, with capital letters before small ones. It is off unless you turn it on, and lists keep their order.</p>
<h2>Large files</h2>
<p>Text over one million characters is kept out of the text box, and only the lines on screen are drawn. The limit is your browser's memory, with a hard stop at 450 MB.</p>
<h2>Keyboard</h2>
<p>In the result: <kbd>↑</kbd> <kbd>↓</kbd> move, <kbd>←</kbd> <kbd>→</kbd> fold and unfold, <kbd>*</kbd> folds or unfolds everything inside, <kbd>Home</kbd> and <kbd>End</kbd> jump. In the search box, <kbd>Enter</kbd> goes to the next match and <kbd>Shift</kbd>+<kbd>Enter</kbd> to the previous one.</p>
</div>`,
};

const sql: Page = {
  path: '/dev/sql-formatter', wide: true, script: 'sql', h1: 'SQL formatter', title: 'SQL formatter for PostgreSQL, MySQL, SQL Server and more',
  description: 'Format SQL in 14 dialects in your browser. Each result is checked so that only spacing changes, and your queries are never sent anywhere.',
  body: `${promise}
<div class="work">
${source('Your SQL', 'Paste SQL here', false)}
<section class="pane" aria-label="Result">
<div class="bar"><label class="pick">Dialect <select id="lang">${opt([['sql', 'Standard SQL'], ['postgresql', 'PostgreSQL'], ['mysql', 'MySQL'], ['mariadb', 'MariaDB'], ['sqlite', 'SQLite'], ['transactsql', 'SQL Server (T-SQL)'], ['plsql', 'Oracle (PL/SQL)'], ['bigquery', 'BigQuery'], ['snowflake', 'Snowflake'], ['redshift', 'Redshift'], ['spark', 'Spark'], ['trino', 'Trino'], ['duckdb', 'DuckDB'], ['clickhouse', 'ClickHouse']])}</select></label><span class="grow"></span><button type="button" id="copy" class="main" data-need disabled>Copy</button><button type="button" id="download" data-need disabled>Download</button></div>
<div class="bar sub"><label class="pick">Keywords <select id="case">${opt([['preserve', 'As written'], ['upper', 'UPPER'], ['lower', 'lower']])}</select></label><label class="pick">Indent <select id="indent">${INDENT}</select></label></div>
<p id="status" role="status"></p>
<div id="msg" aria-live="polite"></div>
<pre id="out" tabindex="0" role="region" aria-label="Formatted SQL"></pre>
</section>
</div>
${ferry('Testing the API in front of this database? Try', ', a free, open-source, self-hosted API client.')}
<div class="help">
<h2>How the check works</h2>
<p>After formatting, a separate piece of code splits your query and the result into words, strings, comments and operators, and compares them. If anything other than spacing or the keyword case you chose is different, you see a warning. You also see one when a new space may have split something that belongs together.</p>
<h2>Pick the right dialect</h2>
<p>Databases differ in how they quote names, write comments and escape text. If a query fails or looks odd, choose its database from the list. The formatter does not connect to a database, so it cannot tell you whether the query will run.</p>
<p>Lines such as <code>GO</code> (SQL Server), a single <code>/</code> or <code>SET SERVEROUTPUT ON</code> (Oracle), <code>DELIMITER</code> (MySQL) and <code>\\d</code> (psql) are for the program that runs the script. They stay on their own line. Rows of data after <code>COPY … FROM STDIN</code> are kept as they are.</p>
</div>`,
};

const uuid: Page = {
  path: '/dev/uuid-generator', script: 'uuid', h1: 'UUID generator and inspector', title: 'UUID generator (v4 and v7) and inspector',
  description: 'Generate up to 100,000 random v4 or time-ordered v7 UUIDs in your browser, or paste one to see its version, time and other forms.',
  body: `<section class="pane tall" aria-label="Generator">
<div class="bar">${seg('ver', 'Version', [['4', 'Version 4, random'], ['7', 'Version 7, sorts by time']])}<label class="pick">How many <input type="number" id="count" min="1" max="100000" value="5" inputmode="numeric"></label><button type="button" id="make" class="main">Generate</button><span class="grow"></span><button type="button" id="copy">Copy</button><button type="button" id="download">Download</button></div>
<div class="bar sub"><label class="tick"><input type="checkbox" id="hyphens" checked>Hyphens</label><label class="tick"><input type="checkbox" id="upper">Capital letters</label><label class="tick"><input type="checkbox" id="comma">Commas</label><label class="pick">Around each <select id="wrap">${opt([['none', 'Nothing'], ['double', '"Double quotes"'], ['single', "'Single quotes'"], ['braces', '{Braces}']])}</select></label></div>
<pre id="out" tabindex="0" role="region" aria-label="Generated UUIDs"></pre>
</section>
<p id="status" role="status"></p>
<section class="inspect">
<h2>Look inside a UUID</h2>
<div class="bar bare"><input type="text" id="id" aria-label="UUID to inspect" aria-describedby="info" placeholder="Paste a UUID" autocomplete="off" autocapitalize="off" spellcheck="false"><button type="button" id="usefirst">Use the first one above</button></div>
<div id="info" aria-live="polite"></div>
</section>
${ferry('Need a new UUID in every test request? Put <code>{{$guid}}</code> in a request in', ', a free, self-hosted API client.')}
<div class="help">
<h2>Version 4 or version 7?</h2>
<p>Version 4 is random and tells nobody anything. Version 7 starts with the time in milliseconds, so new IDs sort after old ones. That usually suits database keys better, because new rows are added at the end of an index. Anyone who sees a version 7 UUID can read when it was made.</p>
<h2>Where the randomness comes from</h2>
<p>Every UUID uses your browser's cryptographic random generator. Version 7 IDs made in one tab always increase, even within the same millisecond.</p>
</div>`,
};

const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const cron: Page = {
  path: '/dev/cron-expression', script: 'cron', h1: 'Cron expression builder', title: 'Cron expression builder and explainer',
  description: 'Build a cron expression or paste one to read it in plain English and see its next runs in any time zone, including daylight saving changes.',
  body: `<section class="cron">
<div class="bar bare"><input type="text" id="expr" value="0 9 * * 1-5" aria-label="Cron expression" aria-describedby="msg" autocomplete="off" autocapitalize="off" spellcheck="false"><button type="button" id="copy" class="main">Copy</button></div>
<div id="cells" aria-hidden="true"></div>
<p id="text" role="status"></p>
<div id="msg" aria-live="polite"></div>
</section>
<div class="two">
<section><h2>Next runs</h2><label class="pick">Time zone <select id="zone"></select></label><ol id="runs"></ol></section>
<section><h2>Build one</h2>
<form id="builder" autocomplete="off">
<label class="pick">Run <select id="kind">${opt([['minutes', 'every few minutes'], ['hourly', 'every hour'], ['daily', 'every day'], ['weekly', 'on chosen weekdays'], ['monthly', 'every month']]).replace('value="weekly"', 'value="weekly" selected')}</select></label>
<label class="pick" data-for="minutes">Every <select id="every">${[1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30].map((n) => `<option value="${n}"${n === 5 ? ' selected' : ''}>${n}</option>`).join('')}</select> minutes</label>
<label class="pick" data-for="hourly">At minute <input type="number" id="minute" min="0" max="59" value="0"></label>
<fieldset data-for="weekly" id="days"><legend>Days</legend>${names.map((d, i) => `<label class="tick"><input type="checkbox" value="${(i + 1) % 7}"${i < 5 ? ' checked' : ''}>${d}</label>`).join('')}</fieldset>
<label class="pick" data-for="monthly">On day <input type="number" id="dom" min="1" max="31" value="1"></label>
<label class="pick" data-for="daily weekly monthly">At <input type="time" id="time" value="09:00"></label>
</form>
<h3>Common schedules</h3>
<ul class="presets">${[['*/5 * * * *', 'Every 5 minutes'], ['0 * * * *', 'Every hour'], ['0 0 * * *', 'Every midnight'], ['0 9 * * 1-5', '09:00 on weekdays'], ['0 0 * * 0', 'Every Sunday'], ['0 0 1 * *', 'First of the month'], ['0 0 1 1,4,7,10 *', 'Every quarter']].map(([e, t]) => `<li><button type="button" class="link" data-expr="${e}"><code>${e}</code></button> ${t}</li>`).join('')}</ul>
</section>
</div>
${ferry('Does this job call an API? Test the request first in', ', a free, self-hosted API client.')}
<div class="help">
<h2>Which cron is this?</h2>
<p>The standard five fields used by Linux crontab, Kubernetes CronJobs and GitHub Actions. Shortcuts such as <code>@daily</code> are read too, but GitHub Actions does not accept them. Quartz and Spring add a seconds field and extra letters. Those are pointed out, not guessed at.</p>
<h2>Clock changes</h2>
<p>When clocks go forward, some local times do not exist. When they go back, some happen twice. The list marks both. Set the server or scheduler to UTC if the job must never be skipped or repeated. GitHub Actions uses UTC unless you choose a zone. Time zone rules come from your browser, so keep it up to date: governments change them, sometimes at short notice.</p>
<h2>Both day fields</h2>
<p>If you set the day of month and the day of week, cron runs when either one matches. <code>0 0 13 * 5</code> means every 13th and every Friday, not only Friday the 13th.</p>
</div>`,
};

const DIR = seg('dir', 'Direction', [['encode', 'Encode'], ['decode', 'Decode']]);
const time: Page = {
  path: '/dev/epoch-converter', script: 'time', h1: 'Epoch and Unix time converter', title: 'Epoch converter: Unix timestamp to date and back',
  description: 'Convert Unix timestamps in seconds, milliseconds, microseconds or nanoseconds to dates in any time zone, and dates back to timestamps.',
  body: `<p class="promise">Now: <code id="clock"></code> <button type="button" class="link" id="copynow" aria-label="Copy the time now">Copy</button></p>
<section class="cron">
<div class="bar bare"><input type="text" id="expr" aria-label="Timestamp or date" aria-describedby="msg" placeholder="1700000000 or 2026-12-25 09:30" autocomplete="off" autocapitalize="off" spellcheck="false"><button type="button" id="now" class="main">Use now</button></div>
<div class="bar bare opts"><label class="pick">Time zone <select id="zone"></select></label><label class="pick">Unit <select id="unit">${opt([['auto', 'Detect'], ['s', 'Seconds'], ['ms', 'Milliseconds'], ['us', 'Microseconds'], ['ns', 'Nanoseconds']])}</select></label></div>
<p id="text" role="status"></p>
<div id="msg" aria-live="polite"></div>
<table class="rows" aria-label="The same moment in other forms"><tbody id="rows"></tbody></table>
</section>
${ferry('Sending timestamps to an API? Build the request in', ', a free, self-hosted API client.')}
<div class="help">
<h2>What you can type</h2>
<p>A number is read as a timestamp. Up to 11 digits means seconds, 12 to 14 milliseconds, 15 to 17 microseconds, and more means nanoseconds. Choose the unit yourself if that guess is wrong. A date looks like <code>2026-12-25</code>, <code>2026-12-25 09:30</code> or <code>2026-12-25T09:30:00Z</code>. Without a Z or an offset, it is read in the time zone you chose. Time zone rules come from your browser, so keep it up to date: governments change them, sometimes at short notice.</p>
<h2>Exact numbers</h2>
<p>JavaScript cannot hold current nanosecond timestamps exactly in a normal number. This tool uses whole-number arithmetic, so every digit is kept. Smaller units are rounded down when shown in a larger one.</p>
</div>`,
};
const base64: Page = {
  path: '/dev/base64', wide: true, script: 'base64', h1: 'Base64 encoder and decoder', title: 'Base64 encode and decode, text or files',
  description: 'Encode text or files to Base64 and decode them back in your browser. Handles UTF-8, URL-safe Base64 and data addresses, and sends nothing anywhere.',
  body: `${promise}
<div class="work short">
<section class="pane" aria-label="Input">
<div class="bar">${DIR}<span class="grow"></span><button type="button" id="open">Open file</button><input type="file" id="file" hidden><button type="button" id="sample">Example</button><button type="button" id="clear">Clear</button></div>
<label class="sr" for="in" id="inlabel">Your text</label><textarea id="in" class="soft" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea>
<div id="held" hidden><strong></strong><p>The file is in memory in this tab only.</p></div>
</section>
<section class="pane" aria-label="Result">
<div class="bar"><span data-dir="encode"><label class="tick"><input type="checkbox" id="url">URL-safe</label></span><span data-dir="encode"><label class="tick"><input type="checkbox" id="pad" checked>Padding</label></span><span data-dir="encode"><label class="tick"><input type="checkbox" id="wrap">76 per line</label></span><span class="grow"></span><button type="button" id="swap">Swap</button><button type="button" id="copy" class="main" data-need disabled>Copy</button><button type="button" id="download" data-need disabled>Download</button></div>
<p id="status" role="status"></p>
<div id="msg" aria-live="polite"></div>
<pre id="out" class="soft" tabindex="0" role="region" aria-label="Result text"></pre>
</section>
</div>
${ferry('Need a Basic auth header? Type the name and password in', ', a free, self-hosted API client, and it does this step.')}
<div class="help">
<h2>Base64 is not encryption</h2>
<p>Anyone can decode it. It only turns bytes into safe characters, which makes the data about a third larger.</p>
<h2>Files and other encodings</h2>
<p>Text is read and written as UTF-8. When decoded data is not text, you see its first bytes and can download the file. Files up to 50 MB work. Browsers turn Windows line breaks (CR LF) into plain ones (LF) when you paste text, so open the file instead if that matters.</p>
</div>`,
};
const url: Page = {
  path: '/dev/url-encoder', wide: true, script: 'url', h1: 'URL encoder and decoder', title: 'URL encode and decode, with a query parameter table',
  description: 'Percent-encode or decode text and web addresses in your browser, and read query parameters in a table. Nothing you paste is sent anywhere.',
  body: `${promise}
<div class="work short">
<section class="pane" aria-label="Input">
<div class="bar">${DIR}<span class="grow"></span><button type="button" id="sample">Example</button><button type="button" id="clear">Clear</button></div>
<textarea id="in" class="soft" aria-label="Text or address" placeholder="Paste text or an address here" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea>
</section>
<section class="pane" aria-label="Result">
<div class="bar"><label class="pick" data-dir="encode">For <select id="mode">${opt([['part', 'One value or path part'], ['form', 'A form value (space becomes +)'], ['url', 'A whole address']])}</select></label><label class="tick" data-dir="decode"><input type="checkbox" id="plus">Read + as a space</label><span class="grow"></span><button type="button" id="swap">Swap</button><button type="button" id="copy" class="main" disabled>Copy</button></div>
<p id="status" role="status"></p>
<div id="msg" aria-live="polite"></div>
<pre id="out" class="soft" tabindex="0" role="region" aria-label="Result text"></pre>
</section>
</div>
<section id="parts" hidden><h2>Query parameters</h2><table class="rows" aria-label="Query parameters"><tbody id="params"></tbody></table></section>
${ferry('To edit parameters in a table and send the request, try', ', a free, open-source, self-hosted API client.')}
<div class="help">
<h2>Which option do I need?</h2>
<p>For a value you put into an address, such as a search word, choose "One value". It also encodes <code>&amp;</code>, <code>=</code>, <code>/</code> and <code>?</code>. For a complete address with spaces or accents, choose "A whole address". It keeps the characters that give an address its shape, and leaves codes such as <code>%20</code> alone.</p>
<h2>Plus signs</h2>
<p>Web forms write a space as <code>+</code>. Everywhere else a plus is just a plus. The parameter table reads it as a space, as servers usually do.</p>
</div>`,
};
const jwt: Page = {
  path: '/dev/jwt-decoder', script: 'jwt', h1: 'JWT decoder and checker', title: 'JWT decoder and signature checker',
  description: 'Decode a JSON Web Token, see when it expires and check its signature in your browser. Tokens and keys are never sent anywhere.',
  body: `<p class="promise">Tokens and keys stay in this browser tab. <a href="/dev/privacy">Check it yourself</a></p>
<section class="pane token" aria-label="Token">
<div class="bar"><label class="name" for="in">Your token</label><span class="grow"></span><button type="button" id="sample">Example</button><button type="button" id="clear">Clear</button></div>
<textarea id="in" class="soft" placeholder="Paste a token here. It usually starts with eyJ" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea>
</section>
<div id="msg" aria-live="polite"></div>
<div id="decoded" hidden>
<p id="when" role="status"></p>
<div id="claims"></div>
<div class="two">
<section><div class="bar bare"><h2>Payload</h2><span class="grow"></span><button type="button" id="copybody" aria-label="Copy payload">Copy</button></div><pre class="cmd" id="body" tabindex="0" role="region" aria-label="Payload"></pre></section>
<section><div class="bar bare"><h2>Header</h2><span class="grow"></span><button type="button" id="copyhead" aria-label="Copy header">Copy</button></div><pre class="cmd" id="head" tabindex="0" role="region" aria-label="Header"></pre></section>
</div>
<h2>Check the signature</h2>
<label for="key" id="keylabel">Secret</label>
<textarea id="key" class="box soft" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea>
<div id="b64row"><label class="tick"><input type="checkbox" id="b64">The secret is written in Base64</label></div>
<p id="result" role="status"></p>
</div>
${ferry('To send a token with every request, set it once in', ', a free, self-hosted API client.')}
<div class="help">
<h2>Reading is not trusting</h2>
<p>The header and payload of a token are only Base64, so anyone can read or write them. The signature shows who made the token. A real login system must also check the expiry, issuer and audience on the server.</p>
<h2>Supported methods</h2>
<p>HS, RS, PS and ES with 256, 384 or 512, and EdDSA with Ed25519 where the browser supports it. Public keys can be PEM (<code>BEGIN PUBLIC KEY</code>), a JWK, or a JWK set. Encrypted tokens (JWE) cannot be read.</p>
</div>`,
};

const regex: Page = {
  path: '/dev/regex-tester', wide: true, script: 'regex', h1: 'Regular expression tester', title: 'JavaScript regex tester that cannot hang',
  description: 'Test a JavaScript regular expression in your browser: matches, groups and replacements. Slow patterns are stopped. Nothing you paste is sent anywhere.',
  body: `${promise}
<div class="bar bare inspect pattern"><label class="sr" for="expr">Pattern</label><input type="text" id="expr" aria-describedby="msg" placeholder="Pattern, or paste /pattern/flags" spellcheck="false" autocomplete="off" autocapitalize="off"><button type="button" id="sample">Example</button><button type="button" id="clear">Clear</button></div>
<div class="bar bare opts">${[['g', 'All matches'], ['i', 'Ignore case'], ['m', '^ and $ match at each line'], ['s', '. matches line breaks'], ['u', 'Unicode'], ['v', 'Unicode sets']].map(([f, t]) => `<label class="tick"><input type="checkbox" id="f-${f}"${f === 'g' ? ' checked' : ''}>${t} <code>${f}</code></label>`).join('')}</div>
<div class="work short">
<section class="pane" aria-label="Your text">
<div class="bar"><label class="name" for="in">Your text</label></div>
<textarea id="in" class="soft" placeholder="Paste the text to search here" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea>
</section>
<section class="pane" aria-label="Result">
<div class="bar">${seg('view', 'Show', [['lines', 'In the text'], ['list', 'List'], ['replace', 'Replace']])}<span class="grow"></span><span class="duo"><button type="button" id="prev" class="ico" disabled aria-label="Previous match">↑</button><button type="button" id="next" class="ico" disabled aria-label="Next match">↓</button></span><button type="button" id="copy" class="main" disabled>Copy</button></div>
<div class="bar" id="byrow" hidden><label class="pick by">Replace with <input type="text" id="by" spellcheck="false" autocomplete="off" autocapitalize="off"></label></div>
<p id="status" role="status"></p>
<div id="msg" aria-live="polite"></div>
<div id="found" class="rowsbox" tabindex="0" role="region" aria-label="Matches"></div>
<pre id="out" class="soft" tabindex="0" role="region" aria-label="Text after replacing" hidden></pre>
</section>
</div>
${ferry('Need to pull a value out of an API response? Look at it first with', ', a free, open-source, self-hosted API client.')}
<div class="help">
<h2>Which kind of pattern is this?</h2>
<p>JavaScript, run by your own browser, so it behaves as in a web page. Python, PHP, Java and Go differ in places. For the common differences, a note says so. A text box keeps every line break as <code>\\n</code>, so <code>\\r\\n</code> finds nothing here.</p>
<h2>Patterns that hang</h2>
<p>Some patterns, such as <code>(a+)+$</code>, can take years on a short text. Here the search runs apart from the page and is stopped after 3 seconds.</p>
<h2>Replacing</h2>
<p><code>$1</code> is the first group, <code>$&lt;name&gt;</code> a named group, <code>$&amp;</code> the whole match and <code>$$</code> a dollar sign. <code>\\n</code> and <code>\\t</code> give a line break and a tab, and <code>\\\\</code> one backslash. "Copy" gives the matches, one per line, or the replaced text.</p>
</div>`,
};

const diff: Page = {
  path: '/dev/compare', wide: true, script: 'diff', h1: 'Compare text or JSON', title: 'Compare two texts or JSON documents',
  description: 'See the differences between two texts or two JSON documents in your browser. JSON mode ignores spacing and key order. Nothing is sent anywhere.',
  body: `${promise}
<div class="work pair">
<section class="pane" aria-label="First text"><div class="bar"><label class="name" for="left">First text</label><span class="grow"></span><button type="button" id="open-left" aria-label="Open file as first text">Open file</button><input type="file" id="file-left" hidden></div><textarea id="left" wrap="off" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea></section>
<section class="pane" aria-label="Second text"><div class="bar"><label class="name" for="right">Second text</label><span class="grow"></span><button type="button" id="open-right" aria-label="Open file as second text">Open file</button><input type="file" id="file-right" hidden></div><textarea id="right" wrap="off" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea></section>
</div>
<section class="pane result" aria-label="Differences">
<div class="bar">${seg('kind', 'Compare as', [['text', 'Text'], ['json', 'JSON']])}<label class="tick"><input type="checkbox" id="nospace">Ignore spacing</label><label class="tick"><input type="checkbox" id="nocase">Ignore case</label><label class="tick"><input type="checkbox" id="full">Show everything</label><span class="grow"></span><span class="duo"><button type="button" id="prev" class="ico" data-need disabled aria-label="Previous change">↑</button><button type="button" id="next" class="ico" data-need disabled aria-label="Next change">↓</button></span><button type="button" id="copy" data-need disabled>Copy as patch</button><button type="button" id="sample">Example</button><button type="button" id="swap">Swap</button><button type="button" id="clear">Clear</button></div>
<p id="status" role="status"></p>
<div id="msg" aria-live="polite"></div>
<div id="diff" class="rowsbox" tabindex="0" role="region" aria-label="Differences, line by line"></div>
</section>
${ferry('Comparing two API responses? You can fetch both with', ', a free, open-source, self-hosted API client.')}
<div class="help">
<h2>Comparing JSON</h2>
<p>JSON mode puts keys in the same order and uses the same spacing on both sides, then compares line by line. Large numbers are compared digit by digit, so <code>9007199254740993</code> and <code>9007199254740992</code> are different here, although JavaScript treats them as the same number. Text escapes do not count: <code>"\\u00e9"</code> equals <code>"é"</code>. The order of a list counts.</p>
<h2>Patches</h2>
<p>"Copy as patch" gives a unified diff, the format that git and the patch program read. It has the name of the first file you opened, or <code>file</code> if you pasted the text. git finds the file by that name, so correct it if needed. In JSON mode it is a patch for the sorted version you see, not for your original file. The text boxes keep plain line breaks only, so a patch may not apply to a file with Windows line breaks. If you ignore spacing or case, lines that differ only in that way are left as they are in the first text.</p>
</div>`,
};

const home: Page = {
  path: '/dev/', h1: TAGLINE, title: 'Private developer tools: JSON, SQL, JWT, regex and more', description: 'JSON and SQL formatters, UUID, cron, time, Base64, URL, JWT, regex and compare tools that run in your browser. Nothing you paste is sent anywhere, and you can check that yourself.',
  body: `<ul class="tools">${TOOLS.map((t) => `<li><a href="${t.path}"><strong>${t.name}</strong><span>${t.line}</span></a></li>`).join('')}</ul>
<section class="prose">
<h2>Why this exists</h2>
<p>In November 2025 the security firm watchTowr reported that it had collected more than 80,000 saved entries from two popular code formatting sites, through their public "recent links" pages and guessable share links. Passwords, API keys and private keys were among them. <a href="https://www.helpnetsecurity.com/2025/11/25/code-formatting-sites-exposing-secrets/" rel="noopener">Help Net Security has the story</a>.</p>
<p>These tools have no online saving, no share links, no accounts and no server that receives your text. There is nothing to leak because nothing is sent.</p>
<h2>Check it in one minute</h2>
<ol><li>Open any tool, then turn off your internet connection.</li><li>Paste something and use the tool. It still works.</li></ol>
<p>The <a href="/dev/privacy">privacy page</a> shows how to watch the network and read the rule that stops the page from sending data.</p>
</section>
${ferry('For sending API requests, not just reading them, there is', ', a free, open-source, self-hosted API client from the same developer.')}`,
};

const privacy: Page = {
  path: '/dev/privacy', title: 'Developer tools: privacy and how to check it', h1: 'Privacy of the developer tools, and how to check it', description: `What the ${NAME} developer tools do with your text, what they store, and three ways to check that nothing is sent.`,
  body: `<section class="prose">
<p>This page is about the developer tools, the pages whose address starts with <code>/dev/</code>. The video, audio, photo and PDF tools have <a href="/privacy">their own page</a>: they never upload your files either, but some download AI models, and those pages count visits.</p>
<h2>What happens to your text</h2>
<p>The tools run in your browser. What you paste or open stays in the memory of that tab and is gone when you close it. Some browsers refill a text box after a reload. That is the browser's own feature, and Clear empties the box.</p>
<ul><li>No uploads, accounts, share links or save feature.</li><li>No analytics, ads, cookies or error reports on these pages.</li><li>No code, fonts or images from other sites.</li></ul>
<h2>What is stored</h2>
<p>Two things, both only in your browser: your theme choice if you change it, and a copy of the files of these tools so they work offline. You can delete that copy on the <a href="/dev/about#offline">About page</a>.</p>
<p>The company that hosts these pages can see ordinary visit details, such as your IP address and which page you opened, as with any website. It cannot see what you paste.</p>
<h2>Check it yourself</h2>
<h3>1. Go offline</h3>
<p>Open a tool, disconnect from the internet and use it. It still works, even after a reload.</p>
<h3>2. Watch the network</h3>
<ol><li>Open a tool and press <kbd>F12</kbd> (on a Mac, <kbd>Option</kbd>+<kbd>Command</kbd>+<kbd>I</kbd>).</li><li>Choose the Network tab and clear the list.</li><li>Paste some text and use the tool. No request with your text appears. You may see entries that start with <code>blob:</code> when you download a result. Those stay inside the browser.</li></ol>
<h3>3. Read the rule</h3>
<p>Every developer tool page carries a Content Security Policy, a rule that the browser enforces. View the page source and look for <code>connect-src 'none'</code>. It stops scripts on the page from sending requests, and the rest of the policy allows files from this site only. In the Console tab, this command should fail:</p>
<pre class="cmd">fetch('https://example.com')</pre>
<p>The limits, so you know them: the policy cannot stop a browser extension from reading the page. Browsers do not apply it to a few special features, such as video-call connections (WebRTC), which these pages do not use. It also does not stop you from following a link to another site. The service worker that saves the offline copy may fetch only this site's own files. It never receives your text.</p>
</section>`,
};

const about: Page = {
  path: '/dev/about', title: 'About the developer tools', h1: 'About the developer tools', description: 'What the developer tools are, how to use them offline, update them and remove them.',
  body: `<section class="prose">
<p>This is the developer part of <a href="/">${NAME}</a>: ten small tools that do their work in your browser. They are free, with no ads or accounts.</p>
${REPO ? `<p><a href="${REPO}" rel="noopener">Read the source or star it on GitHub</a></p>` : ''}
<h2 id="offline">Offline use, updates and removal</h2>
<p><strong>Install:</strong> nothing is needed. After your first visit all ten developer tools are saved in your browser and work offline. To open it like an app, use your browser's "Install" or "Add to Home Screen" option if it has one.</p>
<p><strong>Update:</strong> your browser looks for a new version now and then and uses it after you close every tab with a developer tool. You can also check now.</p>
<p><strong>Remove:</strong> this deletes the saved copy of the developer tools. The rest of ${NAME} is not touched. If you installed the app, also uninstall it from your browser or device.</p>
<p class="acts"><button type="button" id="update">Check for updates</button> <button type="button" id="remove">Remove the offline copy</button></p>
<p id="offline-status" role="status"></p>
<h2>Credits</h2>
<p>SQL formatting uses the open-source <a href="https://github.com/sql-formatter-org/sql-formatter" rel="noopener">sql-formatter</a> library. Every other developer tool is written for this site. See the <a href="/dev/licences">licences</a>.</p>
</section>
${ferry('Also by this developer:', ', a free, open-source, self-hosted API client for one person or a whole team.')}`,
};

const missing: Page = { path: '/dev/404', title: 'Page not found', h1: 'This page does not exist', description: 'Page not found.', body: `<p>Try one of the developer tools: ${TOOLS.map((t) => `<a href="${t.path}">${t.nav}</a>`).join(', ')}.</p>` };
const licences = (text: string): Page => ({ path: '/dev/licences', title: 'Licences of the developer tools', h1: 'Licences of the developer tools', description: 'Licences of the open-source code in the developer tools.', body: `<section class="prose"><p>${NAME} is under the MIT licence. The developer tools include the code below, all under permissive licences. The software and AI models of the other tools are on <a href="/licenses">their own page</a>.</p>${text}</section>` });

export const pages = (licenceHtml: string): Page[] => [home, json, sql, uuid, cron, time, base64, url, jwt, regex, diff, privacy, about, licences(licenceHtml), missing];
export { DEV_PATHS } from '../tools.ts';
export { THEME_BOOT, html } from './layout.ts';
