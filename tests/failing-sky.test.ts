import { describe, expect, it } from 'vitest';
import { Pix } from '../src/render/pix.ts';
import { Renderer } from '../src/render/renderer.ts';
import { sceneFor } from '../src/render/scene.ts';
import { crashLook, drawFailingSky } from '../src/render/scenes/crash.ts';
import { World } from '../src/sim/world.ts';
import { LEVELS } from '../src/sim/levels/index.ts';
import { noInput, type LevelDef } from '../src/sim/types.ts';

const make = (level: LevelDef) => new World({ level, players: [{ char: 'vex', bot: false }], seed: 2, seconds: 60.01, countdown: 0, glitchPool: [] });
const changed = (a: Uint32Array, b: Uint32Array) => a.reduce((n, v, i) => n + (v !== b[i] ? 1 : 0), 0) / a.length;

describe('the failing sky', () => {
  it.each(LEVELS)('covers every pixel of $id', (level) => {
    const w = make(level), r = new Renderer(w, { reduceFlashing: false });
    for (let i = 0; i < 300; i++) {
      w.step([noInput()]); r.update(1 / 60, w.drain());
      if (i % 30 === 0) expect(r.draw().data.every((v) => v >>> 24 === 255)).toBe(true);
    }
  });
  it('has lightning, except when flashing is reduced', () => {
    const look = crashLook(sceneFor(LEVELS[0]), make(LEVELS[0])), a = new Pix(640, 316), b = new Pix(640, 316);
    let bolts = 0, before: Uint32Array | null = null;
    for (let t = 0; t < 15; t += 0.1) {
      drawFailingSky(a, look, t, 1, t, false); drawFailingSky(b, look, t, 1, t, true);
      if (changed(a.data, b.data) > 0) bolts++;
      if (before) expect(changed(before, b.data)).toBeLessThan(0.05);
      before = b.data.slice();
    }
    expect(bolts).toBeGreaterThan(2);
  });
});
