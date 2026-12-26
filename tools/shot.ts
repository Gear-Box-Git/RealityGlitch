// Headless screenshots of a bot match, no browser needed.
//   npm run shot -- level=yard glitch=gravity,echo at=2,4,6 seed=3 out=shots/a.png scale=2 cols=2 [left=50] [pin=1] [calm=1]
//   from=3 n=12 step=2     a sequence instead of `at`: 12 frames at 30 fps from second 3
//   crop=320x158           cut each frame down, centred on rival `on` (0..3) or on `mid=x,y`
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
const when = a.from
  ? Array.from({ length: Number(a.n ?? 12) }, (_, i) => Math.round(Number(a.from) * 60) + i * Number(a.step ?? 2))
  : (a.at ?? '1,3,5,7').split(',').map((s) => Math.round(Number(s) * 60));
const frames: Pix[] = [], g = (a.glitch ?? '').split(',').filter(Boolean);
const [cw, ch] = (a.crop ?? `640x316`).split('x').map(Number);
for (let f = 0; f <= Math.max(...when); f++) {
  if (f === 30) for (const id of g) { const def = glitchById(id); w.active.push({ def, age: 0 }); def.start?.(w); }
  if (a.pin && f === 60) w.dropPin(w.players[0]);
  w.step(bots.map((b) => b.think(w)));
  r.update(TICK, w.drain());
  if (!when.includes(f)) continue;
  const s = r.draw(), c = new Pix(cw, ch), q = w.players[Number(a.on ?? 0)], [mx, my] = a.mid ? a.mid.split(',').map(Number) : a.crop ? [q.x, q.y] : [320, 158];
  c.ox = Math.round(Math.max(0, Math.min(s.w - cw, mx - cw / 2))); c.oy = Math.round(Math.max(0, Math.min(s.h - ch, my - ch / 2)));
  c.blit(s, 0, 0);
  frames.push(c);
}
savePng(a.out ?? 'shots/shot.png', frames, Number(a.cols ?? 2), Number(a.scale ?? 1));
console.log('saved', a.out ?? 'shots/shot.png', 'scores', w.players.map((p) => p.banked).join(' '));
