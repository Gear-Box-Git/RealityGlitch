// Headless screenshots of a bot match, no browser needed.
//   npm run shot -- level=yard glitch=gravity,echo at=2,4,6 seed=3 out=shots/a.png scale=2 cols=2 [left=50] [pin=1]
import { World } from '../src/sim/world.ts';
import { LEVELS } from '../src/sim/levels/index.ts';
import { CHAR_IDS, TICK } from '../src/sim/types.ts';
import { glitchById } from '../src/sim/glitches.ts';
import { Bot } from '../src/bots/bot.ts';
import { Renderer } from '../src/render/renderer.ts';
import { Pix } from '../src/render/pix.ts';
import { savePng } from './png.ts';

const a = Object.fromEntries(process.argv.slice(2).filter((s) => s.includes('=')).map((s) => s.split('=') as [string, string]));
const w = new World({ level: LEVELS.find((l) => l.id === (a.level ?? 'yard'))!, players: CHAR_IDS.map((char) => ({ char, bot: true })), seed: Number(a.seed ?? 1), countdown: 0, glitchPool: a.glitch ? [] : undefined });
if (a.left) { w.time = w.length - Number(a.left); }
const bots = w.players.map((p) => new Bot(p.id)), r = new Renderer(w, { reduceFlashing: a.calm === '1' });
const times = (a.at ?? '1,3,5,7').split(',').map(Number), frames: Pix[] = [];
const g = (a.glitch ?? '').split(',').filter(Boolean);
for (let f = 0; f <= Math.max(...times) * 60; f++) {
  if (f === 30) for (const id of g) { const def = glitchById(id); w.active.push({ def, age: 0 }); def.start?.(w); }
  if (a.pin && f === 60) w.dropPin(w.players[0]);
  w.step(bots.map((b) => b.think(w)));
  r.update(TICK, w.drain());
  if (times.some((t) => Math.round(t * 60) === f)) { const s = r.draw(), c = new Pix(s.w, s.h); c.data.set(s.data); frames.push(c); }
}
savePng(a.out ?? 'shots/shot.png', frames, Number(a.cols ?? 2), Number(a.scale ?? 1));
console.log('saved', a.out ?? 'shots/shot.png', 'scores', w.players.map((p) => p.banked).join(' '));
