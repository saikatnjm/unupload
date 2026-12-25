// The developer tools. The home page, the pages under /dev/ and the sitemap (astro.config.mjs) read this list. Keep it free of imports.
export const TOOLS = [
  { path: '/dev/json-formatter', nav: 'JSON', name: 'JSON formatter and viewer', line: 'Format, check, minify and browse JSON. Big numbers and repeated keys stay exactly as they are.' },
  { path: '/dev/sql-formatter', nav: 'SQL', name: 'SQL formatter', line: 'Tidy up queries in 14 dialects, with a check that only the spacing changed.' },
  { path: '/dev/uuid-generator', nav: 'UUID', name: 'UUID generator and inspector', line: 'Make up to 100,000 version 4 or 7 UUIDs, or see what is inside one.' },
  { path: '/dev/cron-expression', nav: 'Cron', name: 'Cron expression builder', line: 'Read a schedule in plain English and see its next runs in any time zone.' },
  { path: '/dev/epoch-converter', nav: 'Time', name: 'Epoch and Unix time converter', line: 'Turn timestamps into dates and back, exact to the nanosecond, in any time zone.' },
  { path: '/dev/base64', nav: 'Base64', name: 'Base64 encoder and decoder', line: 'Text or files, both ways. Broken input is explained, not guessed at.' },
  { path: '/dev/url-encoder', nav: 'URL', name: 'URL encoder and decoder', line: 'Encode or decode text and addresses, and see query parameters in a table.' },
  { path: '/dev/jwt-decoder', nav: 'JWT', name: 'JWT decoder and checker', line: 'Read a token, see when it expires, and check its signature with your key.' },
  { path: '/dev/regex-tester', nav: 'Regex', name: 'Regular expression tester', line: 'Try a JavaScript pattern on your text. A pattern that runs away is stopped, so the page never hangs.' },
  { path: '/dev/compare', nav: 'Diff', name: 'Text and JSON compare', line: 'See what changed between two texts. JSON mode ignores spacing and key order.' },
];
/** Every page under /dev/ that search engines should know. */
export const DEV_PATHS = ['/dev/', ...TOOLS.map((t) => t.path), '/dev/privacy', '/dev/about', '/dev/licences'];
