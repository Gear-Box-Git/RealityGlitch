// Frame cost of the renderer in Node, median and 95th percentile, by situation.
//   node tools/run.mjs tools/bench.ts [frames=240] [max=7]
import { World } from '../src/sim/world.ts';
import { LEVELS } from '../src/sim/levels/index.ts';
import { CHAR_IDS, TICK } from '../src/sim/types.ts';
import { glitchById } from '../src/sim/glitches.ts';
import { Bot } from '../src/bots/bot.ts';
import { Renderer } from '../src/render/renderer.ts';

const a = Object.fromEntries(process.argv.slice(2).map((s) => s.split('=') as [string, string]));
const frames = Number(a.frames ?? 240), max = Number(a.max ?? 7);
const cases: [string, string[], number][] = [['calm', [], 0], ['one glitch', ['gravity'], 0], ['three glitches', ['gravity', 'echo', 'swap'], 0], ['three glitches, one Pin', ['gravity', 'echo', 'swap'], 1], ['three glitches, four Pins', ['gravity', 'echo', 'swap'], 4]];
let worst = 0;
for (const level of LEVELS) for (const [name, ids, pins] of cases) {
  const w = new World({ level, players: CHAR_IDS.map((char) => ({ char, bot: true })), seed: 3, countdown: 0, glitchPool: [] });
  const bots = w.players.map((p) => new Bot(p.id)), r = new Renderer(w, { reduceFlashing: false }), ms: number[] = [];
  for (const id of ids) { const def = glitchById(id); w.active.push({ def, age: 0 }); def.start?.(w); }
  for (let f = -60; f < frames; f++) {
    if (pins && f % 240 === 0) for (const p of w.players.slice(0, pins)) w.dropPin(p);
    w.step(bots.map((b) => b.think(w)));
    const t0 = performance.now();
    r.update(TICK, w.drain()); r.draw();
    if (f >= 0) ms.push(performance.now() - t0);
  }
  ms.sort((x, y) => x - y);
  const mid = ms[ms.length >> 1];
  worst = Math.max(worst, mid);
  console.log(`${level.id.padEnd(12)} ${name.padEnd(28)} median ${mid.toFixed(2)} ms   p95 ${ms[Math.floor(ms.length * 0.95)].toFixed(2)} ms`);
}
console.log(worst <= max ? `ok: worst median ${worst.toFixed(2)} ms is within ${max} ms` : `SLOW: worst median ${worst.toFixed(2)} ms is over ${max} ms`);
process.exitCode = worst <= max ? 0 : 1;
