import { describe, expect, it } from 'vitest';
import { World } from '../src/sim/world.ts';
import { LEVELS } from '../src/sim/levels/index.ts';
import { CHAR_IDS, noInput, TICK, WORLD_H, WORLD_W, type LevelDef } from '../src/sim/types.ts';
import { glitchById } from '../src/sim/glitches.ts';
import { Bot } from '../src/bots/bot.ts';
import { Renderer } from '../src/render/renderer.ts';
import { Camera } from '../src/render/camera.ts';
import { Pix } from '../src/render/pix.ts';
import { ghost } from '../src/render/fx/echo.ts';
import { sceneFor, type Scene } from '../src/render/scene.ts';

/** Hue 300 to 335, bright and strong enough to read as pink. The title's dusk roses, the nearest thing in the concept art, stop at 0.57 and a spread of 80. */
function magentaIn(p: Pix): string | null {
  const seen = new Set<number>();
  for (let i = 0; i < p.data.length; i++) {
    const v = p.data[i];
    if (seen.has(v)) continue;
    seen.add(v);
    const r = v & 255, g = (v >> 8) & 255, b = (v >> 16) & 255, hi = Math.max(r, g, b), d = hi - Math.min(r, g, b);
    if (d < 85 || d / hi < 0.6 || hi !== r && hi !== b) continue;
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
  it('holds every layer before the first frame, so a first Pin costs nothing extra', () => {
    const real = globalThis.Uint32Array, stage = WORLD_W * WORLD_H;
    for (const level of LEVELS) {
      const { w, step } = match(level, []), r = new Renderer(w, { reduceFlashing: false });
      let made = 0;
      globalThis.Uint32Array = new Proxy(real, { construct: (T, a, N) => { if (a[0] === stage) made++; return Reflect.construct(T, a, N); } });
      try {
        for (let f = 0; f < 60; f++) { if (f === 20) w.dropPin(w.players[0]); step(); r.update(TICK, w.drain()); r.draw(); }
      } finally { globalThis.Uint32Array = real; }
      expect(made, level.id).toBe(0);
    }
  });
  it('sinks bright places into the same night as dark ones, and keeps the Save Point shining', () => {
    for (const level of LEVELS) {
      const { w, step } = match(level, []), r = new Renderer(w, { reduceFlashing: true });
      for (const id of ['mirror', 'tag']) w.active.push({ def: glitchById(id), age: 0 });
      for (let f = 0; f < 300; f++) { step(); w.players.forEach((q) => { q.dead = 9; }); r.update(TICK, w.drain()); }
      const p = r.draw(), luma = (v: number) => ((v & 255) * 0.3 + (v >> 8 & 255) * 0.59 + (v >> 16 & 255) * 0.11) / 255;
      let sum = 0;
      for (const v of p.data) sum += luma(v);
      expect(sum / p.data.length, level.id).toBeLessThan(0.3);
      expect(luma(p.data[Math.round(w.save.y - 21) * WORLD_W + Math.round(w.save.x - 9)]), level.id).toBeGreaterThan(0.38);
    }
  });
  it('shakes doomed ground in one place only, and never when flashing is reduced', () => {
    for (const calm of [false, true]) {
      const w = new World({ level: LEVELS[0], players: CHAR_IDS.map((char) => ({ char, bot: true })), seed: 1, countdown: 0, glitchPool: [], seconds: 60.01 });
      const r = new Renderer(w, { reduceFlashing: calm }), scene = (r as unknown as { scene: Scene }).scene, seen = new Set<number>();
      const solid = scene.solid.bind(scene), blit = r.pix.blit.bind(r.pix);
      scene.solid = (p, ...rest) => { expect(p.ox).toBe(0); solid(p, ...rest); };
      r.pix.blit = (...a) => { seen.add(r.pix.ox); blit(...a); };
      const poly = r.pix.poly.bind(r.pix);
      r.pix.poly = (...a) => { seen.add(r.pix.ox); poly(...a); };
      for (let f = 0; f < 60 * 9; f++) { w.step(w.players.map(noInput)); r.update(TICK, w.drain()); r.draw(); }
      if (calm) expect([...seen]).toEqual([0]); else { expect(seen.size).toBeGreaterThan(2); for (const x of seen) expect(Math.abs(x)).toBeLessThan(3); }
    }
  });
  it('keeps the drone blades from flickering', () => {
    const level = LEVELS.find((l) => l.id === 'rooftop')!, { w } = match(level, []), s = sceneFor(level), drone = w.solids.find((q) => q.hy < 60)!;
    const shot = (t: number) => { const p = new Pix(WORLD_W, WORLD_H); s.backdrop(new Pix(WORLD_W, WORLD_H), w, t, false); s.solid(p, drone, drone.kind, w, t); return p.data; };
    const a = shot(1);
    for (let i = 1; i < 12; i++) expect(shot(1 + i / 60)).toEqual(a);
  });
  it('draws echoes, doubles and rewind places so that they cannot be mixed up', () => {
    const body = () => { const p = new Pix(60, 60); p.rect(20, 5, 20, 50, 0x4a3c84); p.glow(30, 30, 28, 0x70d8e8, 0.1); return p; };
    const count = (p: Pix) => p.data.reduce((n, v) => n + (v ? 1 : 0), 0);
    const whole = count(ghost(body(), 'whole')), striped = count(ghost(body(), 'striped')), hollow = count(ghost(body(), 'hollow'));
    // Only the body itself: its halo must not turn solid.
    expect(whole).toBe(1000); expect(striped).toBeGreaterThan(600); expect(striped).toBeLessThan(700); expect(hollow).toBe(136);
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
