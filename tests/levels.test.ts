import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/sim/levels/index.ts';
import { World } from '../src/sim/world.ts';
import { glitchById } from '../src/sim/glitches.ts';
import { CHAR_IDS, WORLD_W, noInput, type CharId, type Input, type LevelDef, type Vec } from '../src/sim/types.ts';
import { CHARS } from '../src/sim/chars.ts';
import { stepPlayer } from '../src/sim/player.ts';
import { sceneFor } from '../src/render/scene.ts';

const standsOn = (l: LevelDef, v: Vec, margin: number) =>
  l.solids.some((s) => s.kind !== 'liquid' && s.y === v.y && v.x >= s.x + margin && v.x <= s.x + s.w - margin);
const blocked = (l: LevelDef, v: Vec, w: number, h: number) =>
  l.solids.some((s) => s.kind === 'solid' && v.x + w / 2 > s.x && v.x - w / 2 < s.x + s.w && v.y + h / 2 > s.y && v.y - h / 2 < s.y + s.h);

/**
 * Everything one rival can touch, found by playing: from each place they can stand, try each
 * simple move with the real physics and see where it lands. Returns the indices of `goals` met.
 */
function reach(l: LevelDef, spawn: Vec, char: CharId, glitch: string | null, goals: ((x: number, y: number, h: number) => boolean)[]): Set<number> {
  const w = new World({ level: l, players: [{ char, bot: true }], seed: 1, countdown: 0, glitchPool: [] });
  w.crates.length = 0; w.cores.length = 0;
  if (glitch) w.active.push({ def: glitchById(glitch), age: 0 });
  const p = w.players[0], start = { ...p, x: spawn.x, y: spawn.y - p.h / 2 }, met = new Set<number>(), seen = new Set<string>();
  const moves: ((f: number) => Partial<Input>)[] = [() => ({ y: p.gdir })];
  for (const x of [-1, 1]) {
    moves.push((f) => ({ x: f < 5 ? x : 0 }), (f) => ({ x: f < 22 ? x : 0 }), () => ({ x }));
    for (const hold of [12, 26, 99]) moves.push((f) => ({ jump: f > 0, x: f < hold ? x : 0 }), (f) => ({ jump: f > 0, x: f < hold ? 0 : x }));
    moves.push((f) => ({ jump: f % 32 > 0, x }), (f) => ({ jump: f % 32 > 0, x: f < 26 ? -x : x }));
  }
  const queue = [start];
  const rest = () => p.grounded || p.wet;
  while (queue.length && met.size < goals.length) {
    const from = queue.pop()!;
    for (const m of moves) {
      Object.assign(p, from, { prev: noInput(), dead: 0 });
      for (let f = 0; f < 110; f++) {
        stepPlayer(w, p, { ...noInput(), ...m(f) }, 1 / 60);
        if (p.dead > 0) break;
        goals.forEach((g, i) => { if (g(p.x, p.y, p.h)) met.add(i); });
        if (f > 6 && rest() && (f > 40 || p.grounded) && Math.abs(p.vx) < 60) break;
      }
      const key = `${Math.round(p.x / 10)},${Math.round(p.y / 6)}`;
      if (p.dead > 0 || !rest() || seen.has(key)) continue;
      seen.add(key);
      queue.push({ ...p, vx: 0 });
    }
    w.events.length = 0;
  }
  return met;
}

describe('levels', () => {
  it('have unique ids and names', () => {
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
    expect(new Set(LEVELS.map((l) => l.name)).size).toBe(LEVELS.length);
  });
  it('each have a scene of their own', () => {
    expect(new Set(LEVELS.map(sceneFor)).size).toBe(LEVELS.length);
  });
});

describe.each(LEVELS.map((l) => [l.id, l] as const))('level %s', (_, l) => {
  it('is complete', () => {
    expect(l.caption).not.toBe('');
    expect(l.spawns.length).toBeGreaterThanOrEqual(4);
    expect(l.saveAlts.length).toBeGreaterThanOrEqual(3);
    expect(l.coreSpawns.length).toBeGreaterThanOrEqual(7);
    expect(l.crates.length).toBeGreaterThan(0);
    for (const s of l.solids) expect(s.w > 0 && s.h > 0).toBe(true);
  });
  it('spawns rivals on open ground', () => {
    for (const s of l.spawns) {
      expect(standsOn(l, s, 9), `spawn ${s.x},${s.y} on ground`).toBe(true);
      expect(blocked(l, { x: s.x, y: s.y - 22.5 }, 14, 44), `spawn ${s.x},${s.y} clear`).toBe(false);
    }
  });
  it('keeps every Save Point place on ground', () => {
    for (const s of [l.save, ...l.saveAlts]) expect(standsOn(l, s, 18), `save ${s.x},${s.y}`).toBe(true);
  });
  it('keeps cores and crates in the open and in frame', () => {
    for (const c of l.coreSpawns) {
      expect(blocked(l, c, 10, 16), `core ${c.x},${c.y}`).toBe(false);
      expect(c.x > 10 && c.x < WORLD_W - 10 && c.y > 10 && c.y < 300, `core ${c.x},${c.y} in frame`).toBe(true);
    }
    for (const c of l.crates) expect(blocked(l, c, c.s - 1, c.s - 1), `crate ${c.x},${c.y}`).toBe(false);
  });
  it.each([null, 'gravity', 'swap'])('lets every rival reach every core and Save Point (glitch: %s)', (glitch) => {
    const cores = l.coreSpawns.map((c) => (x: number, y: number, h: number) => Math.abs(x - c.x) < 18 && Math.abs(y - c.y) < h / 2 + 11);
    const saves = [l.save, ...l.saveAlts].map((s) => (x: number, y: number, h: number) => Math.abs(x - s.x) < 23 && y + h / 2 > s.y - 44 && y - h / 2 < s.y + 6);
    const names = [...l.coreSpawns.map((c) => `core ${c.x},${c.y}`), ...[l.save, ...l.saveAlts].map((s) => `save ${s.x},${s.y}`)];
    for (const [i, char] of CHAR_IDS.entries()) {
      // Reversed, the hard place to start from is the very top.
      const from = { x: l.spawns[i].x, y: glitch === 'gravity' ? 44 : l.spawns[i].y };
      const met = reach(l, from, char, glitch, [...cores, ...saves]);
      expect(names.filter((_, i) => !met.has(i)), `${CHARS[char].name} cannot reach`).toEqual([]);
    }
  }, 30000);
});
