// Frame cost of the renderer in Node, by situation. Every frame counts, not just the typical one.
//   node tools/run.mjs tools/bench.ts [frames=240] [max=8] [level=yard]
// Each case plays three times from the same seed and a frame scores its best time, which drops whatever
// else the machine was doing. `first` is the worst frame of the first go, compiling and all.
import { World } from '../src/sim/world.ts';
import { LEVELS } from '../src/sim/levels/index.ts';
import { CHAR_IDS, TICK } from '../src/sim/types.ts';
import { glitchById } from '../src/sim/glitches.ts';
import { Bot } from '../src/bots/bot.ts';
import { Renderer } from '../src/render/renderer.ts';

const a = Object.fromEntries(process.argv.slice(2).map((s) => s.split('=') as [string, string]));
const frames = Number(a.frames ?? 240), max = Number(a.max ?? 8), trio = ['gravity', 'echo', 'swap'];
interface Case { name: string; ids: string[]; pins: number; crash?: boolean; }
const cases: Case[] = [
  { name: 'calm', ids: [], pins: 0 }, { name: 'one glitch', ids: ['gravity'], pins: 0 }, { name: 'three glitches', ids: trio, pins: 0 },
  { name: 'three glitches, one Pin', ids: trio, pins: 1 }, { name: 'three glitches, four Pins', ids: trio, pins: 4 },
  { name: 'crash, three glitches, one Pin', ids: trio, pins: 1, crash: true },
];
function play(level: (typeof LEVELS)[number], c: Case): number[] {
  // The crash case begins a second early, so the whole takeover is inside it.
  const w = new World({ level, players: CHAR_IDS.map((char) => ({ char, bot: true })), seed: 3, countdown: 0, glitchPool: [], seconds: c.crash ? 62 : undefined });
  const bots = w.players.map((p) => new Bot(p.id)), r = new Renderer(w, { reduceFlashing: false }), ms: number[] = [];
  for (let f = 0; f < frames; f++) {
    if (f === 30) for (const id of c.ids) { const def = glitchById(id); w.active.push({ def, age: 0 }); def.start?.(w); }
    if (c.pins && f % 200 === 60) for (const p of w.players.slice(0, c.pins)) w.dropPin(p);
    w.step(bots.map((b) => b.think(w)));
    const events = w.drain(), t0 = performance.now();
    r.update(TICK, events); r.draw();
    ms.push(performance.now() - t0);
  }
  return ms;
}
let worst = 0;
for (const level of LEVELS) for (const c of cases) {
  if (a.level && a.level !== level.id) continue;
  const one = play(level, c), two = play(level, c), three = play(level, c), ms = one.map((v, i) => Math.min(v, two[i], three[i])).sort((x, y) => x - y), top = ms[ms.length - 1];
  worst = Math.max(worst, top);
  console.log(`${level.id.padEnd(10)} ${c.name.padEnd(31)} median ${ms[ms.length >> 1].toFixed(2)}   p95 ${ms[Math.floor(ms.length * 0.95)].toFixed(2)}   worst ${top.toFixed(2)}   first ${Math.max(...one).toFixed(1)} ms`);
}
console.log(worst <= max ? `ok: worst frame ${worst.toFixed(2)} ms is within ${max} ms` : `SLOW: worst frame ${worst.toFixed(2)} ms is over ${max} ms`);
process.exitCode = worst <= max ? 0 : 1;
