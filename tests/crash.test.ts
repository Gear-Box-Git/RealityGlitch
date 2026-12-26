import { describe, expect, it } from 'vitest';
import { World } from '../src/sim/world.ts';
import { LEVELS } from '../src/sim/levels/index.ts';
import { CHAR_IDS, noInput, type LevelDef } from '../src/sim/types.ts';
import { Bot } from '../src/bots/bot.ts';
import { CRACK_SECONDS } from '../src/sim/crash.ts';
import { explore } from './explore.ts';

const make = (level: LevelDef, seed: number, seconds: number) => new World({ level, players: CHAR_IDS.map((char) => ({ char, bot: true })), seed, seconds, countdown: 0, glitchPool: [] });
/** A world that crashes on its first tick, left alone for `age` seconds. */
const crashed = (level: LevelDef, seed: number, age: number) => {
  const w = make(level, seed, 60.01);
  for (let i = 0; i < age * 60; i++) { w.step(w.players.map(noInput)); w.drain(); }
  return w;
};

describe.each(LEVELS)('the crash in $id', { timeout: 30000 }, (level) => {
  it('keeps the Save Point on solid ground and warns before anything drops', () => {
    for (const seed of [1, 2, 3]) {
      const w = make(level, seed, 61);
      const warned = new Map<number, number>();
      let fell = 0, kept = Infinity;
      while (!w.over) {
        w.step(w.players.map(noInput));
        w.drain();
        if (!w.crashed) continue;
        const s = w.solids.find((q) => q.id === w.save.solidId)!;
        expect(s && !s.gone && s.fallIn === Infinity).toBe(true);
        expect(Math.abs(s.y - w.save.y)).toBeLessThan(1);
        expect(w.save.x).toBeGreaterThanOrEqual(s.x);
        expect(w.save.x).toBeLessThanOrEqual(s.x + s.w);
        for (const q of w.solids) if (q.island) {
          if (q.fallIn < Infinity && !warned.has(q.id)) warned.set(q.id, w.time);
          if (q.fallIn <= 0 && q.fallIn > -0.017) { fell++; expect(w.time - warned.get(q.id)!).toBeGreaterThan(CRACK_SECONDS - 0.05); }
        }
        kept = Math.min(kept, w.solids.filter((q) => q.island && !q.gone && q.fallIn > 0).length);
        expect(w.crash!.spots.length).toBeGreaterThanOrEqual(2);
      }
      expect(fell).toBeGreaterThan(3);
      expect(kept).toBeGreaterThanOrEqual(3);
    }
  });
  it.each([6, 40, 57])('lets every rival bank two cores %i s in, either way up', (age) => {
    const w = crashed(level, 5, age), start = { x: w.save.x, y: w.save.y };
    for (const char of CHAR_IDS) for (const gravity of [1, -1] as const) {
      const f = explore(w, char, gravity > 0 ? start : { x: 320, y: 22 }, gravity, w.crash!.spots, 2);
      expect({ char, gravity, save: f.save, enough: f.cores.size >= 2 }).toEqual({ char, gravity, save: true, enough: true });
    }
  });
  it('lets bots go on banking', () => {
    let banked = 0;
    for (const seed of [1, 2, 3, 4]) {
      const w = make(level, seed, 75), bots = w.players.map((p) => new Bot(p.id));
      let before = 0;
      while (!w.over) {
        w.step(bots.map((b) => b.think(w)));
        w.drain();
        if (!w.crashed) before = w.players.reduce((n, p) => n + p.banked, 0);
      }
      banked += w.players.reduce((n, p) => n + p.banked, 0) - before;
    }
    expect(banked).toBeGreaterThan(3);
  });
});
