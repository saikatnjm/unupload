// Bundles each test file with esbuild (some Linux Node builds cannot read TypeScript) and runs them.
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const only = process.argv.slice(2);
const files = readdirSync('test').filter((f) => f.endsWith('.test.ts') && (!only.length || only.some((o) => f.startsWith(o))));
await build({ absWorkingDir: process.cwd(), entryPoints: files.map((f) => 'test/' + f), outdir: '.test-build', bundle: true, platform: 'node', format: 'esm', packages: 'external', outExtension: { '.js': '.mjs' }, sourcemap: 'inline', logLevel: 'error' });
process.exit(spawnSync(process.execPath, ['--enable-source-maps', '--test', '--test-concurrency=2', '--test-reporter=spec', ...files.map((f) => '.test-build/' + f.replace('.ts', '.mjs'))], { stdio: 'inherit' }).status ?? 1);
