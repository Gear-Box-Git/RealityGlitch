// Runs a TypeScript tool in Node: node tools/run.mjs tools/shot.ts [args]
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const [entry, ...args] = process.argv.slice(2);
const out = join(mkdtempSync(join(tmpdir(), 'rg-')), 'tool.mjs');
await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', outfile: out, define: { __VERSION__: '"dev"' } });
process.argv = [process.argv[0], entry, ...args];
await import(pathToFileURL(out).href);
