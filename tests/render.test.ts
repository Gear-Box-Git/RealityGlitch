import { describe, expect, it } from 'vitest';
import { World } from '../src/sim/world.ts';
import { LEVELS } from '../src/sim/levels/index.ts';
import { CHAR_IDS, TICK, WORLD_H, WORLD_W, type LevelDef } from '../src/sim/types.ts';
import { glitchById } from '../src/sim/glitches.ts';
import { Bot } from '../src/bots/bot.ts';
import { Renderer } from '../src/render/renderer.ts';
import { Camera } from '../src/render/camera.ts';
import type { Pix } from '../src/render/pix.ts';

/** Hue 300 to 335 with high saturation, bright enough to read as a colour. */
function magentaIn(p: Pix): string | null {
  const seen = new Set<number>();
  for (let i = 0; i < p.data.length; i++) {
    const v = p.data[i];
    if (seen.has(v)) continue;
    seen.add(v);
    const r = v & 255, g = (v >> 8) & 255, b = (v >> 16) & 255, hi = Math.max(r, g, b), d = hi - Math.min(r, g, b);
    if (hi < 90 || d / hi < 0.65 || hi !== r && hi !== b) continue;
    const h = hi === r ? (((g - b) / d) * 60 + 360) % 360 : ((r - g) / d) * 60 + 240;
    if (h >= 300 && h <= 335) return `rgb(${r},${g},${b}) at ${i % p.w},${Math.floor(i / p.w)}`;
  }
  return null;
}
const match = (level: LevelDef, glitchPool: string[] | undefined, seed = 4, countdown = 0) => {
  const w = new World({ level, players: CHAR_IDS.map((char) => ({ char, bot: true })), seed, countdown, glitchPool });
  const bots = w.players.map((p) => new Bot(p.id));
  return { w, step: () => w.step(bots.map((b) => b.think(w))) };
};

describe('renderer', () => {
  for (const level of LEVELS) it(`shows no magenta on ${level.id} while reality holds`, () => {
    const { w, step } = match(level, []), r = new Renderer(w, { reduceFlashing: false });
    for (let f = 0; f < 60 * 30; f++) {
      if (f === 600) w.dropPin(w.players[0]);
      if (f % 300 === 200) w.players[(f / 100) % 4 | 0].carrying = 1;
      if (f === 900) w.kill(w.players[1]);
      step();
      r.update(TICK, w.drain());
      if (f % 9 === 0) expect(magentaIn(r.draw()), `frame ${f}`).toBeNull();
    }
  });
  it('does use magenta once a glitch lands, and the test can see it', () => {
    const { w, step } = match(LEVELS[0], []), r = new Renderer(w, { reduceFlashing: true });
    w.active.push({ def: glitchById('gravity'), age: 0 });
    for (let f = 0; f < 60; f++) { step(); r.update(TICK, w.drain()); }
    expect(magentaIn(r.draw())).not.toBeNull();
  });
  it('changes the picture only gently from frame to frame when flashing is reduced', () => {
    const { w, step } = match(LEVELS[0], []), r = new Renderer(w, { reduceFlashing: true });
    let last: Uint32Array | null = null, worst = 0;
    for (let f = 0; f < 240; f++) {
      // Not swap: its floor changes material in one step, which is news rather than a flash.
      if (f === 40) for (const id of ['gravity', 'echo', 'scale']) w.active.push({ def: glitchById(id), age: 0 });
      if (f === 120) w.dropPin(w.players[0]);
      step(); r.update(TICK, w.drain());
      const d = r.draw().data;
      if (last) { let sum = 0; for (let i = 0; i < d.length; i += 7) sum += Math.abs((d[i] >> 8 & 255) - (last[i] >> 8 & 255)); worst = Math.max(worst, sum / (d.length / 7)); }
      last = d.slice();
    }
    expect(worst).toBeLessThan(6);
  });
  it('never writes to the world', () => {
    const a = match(LEVELS[0], undefined), b = match(LEVELS[0], undefined), r = new Renderer(a.w, { reduceFlashing: false });
    for (let f = 0; f < 60 * 45; f++) { a.step(); b.step(); r.update(TICK, a.w.drain()); if (f % 20 === 0) r.draw(); b.w.drain(); }
    expect(a.w.players.map((p) => [p.x, p.y, p.banked])).toEqual(b.w.players.map((p) => [p.x, p.y, p.banked]));
  });
});

describe('camera', () => {
  it('keeps every living player in the picture and stays on the stage', () => {
    let closest = WORLD_W;
    for (const level of LEVELS) for (const seed of [1, 2, 3]) {
      const { w, step } = match(level, undefined, seed, 3), c = new Camera();
      for (let f = 0; f < 60 * 110; f++) {
        step(); w.drain(); c.update(w, TICK);
        closest = Math.min(closest, c.w);
        const v = c.view(f / 60, false);
        if (v.x < -0.01 || v.y < -0.01 || v.x + v.w > WORLD_W + 0.01 || v.y + v.h > WORLD_H + 0.01) throw new Error(`off the stage at ${f}: ${JSON.stringify(v)}`);
        for (const p of w.players) if (p.dead <= 0 && p.y < WORLD_H && (p.x < v.x - 3 || p.x > v.x + v.w + 3 || p.y < v.y - 3 || p.y > v.y + v.h + 3)) throw new Error(`lost ${p.char} at ${f} on ${level.id} seed ${seed}: ${JSON.stringify([p.x, p.y, v, w.active.map((a) => a.def.id)])}`);
      }
    }
    expect(closest).toBeLessThan(600);
  });
});
