// Bundles the whole game into one self-contained dist/index.html (works from file://).
import { build, context } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const serve = process.argv.includes('--serve');
const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
const inline = {
  name: 'inline-html',
  setup(b) {
    b.onEnd((r) => {
      if (r.errors.length) return;
      const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
      const html = readFileSync('index.html', 'utf8').replace('<!--GAME-->', () => `<script>${js}</script>`);
      mkdirSync('dist', { recursive: true });
      writeFileSync('dist/index.html', html);
      console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KB`);
    });
  },
};
const opts = {
  entryPoints: ['src/main.ts'], bundle: true, format: 'iife', target: 'es2022',
  minify: !serve, write: false, outfile: 'dist/game.js', plugins: [inline],
  define: { __VERSION__: JSON.stringify(version) },
};
if (serve) {
  const ctx = await context(opts);
  await ctx.watch();
  const { createServer } = await import('node:http');
  createServer((_, res) => {
    res.setHeader('content-type', 'text/html');
    res.end(readFileSync('dist/index.html'));
  }).listen(5173, () => console.log('http://localhost:5173'));
} else await build(opts);
