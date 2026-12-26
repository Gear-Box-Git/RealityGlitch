import { describe, expect, it } from 'vitest';
import { World } from '../src/sim/world.ts';
import { LEVELS } from '../src/sim/levels/index.ts';
import { CHAR_IDS, CORE_EVERY, noInput, type CharId, type Crate, type Input, type LevelDef, type SolidDef } from '../src/sim/types.ts';
import { glitchById } from '../src/sim/glitches.ts';
import { hitPlayer, killPlayer } from '../src/sim/player.ts';
import { hopGap } from '../src/sim/reach.ts';
import { Bot } from '../src/bots/bot.ts';

const level = (id: string): LevelDef => LEVELS.find((l) => l.id === id)!;
const solid = (x: number, y: number, w: number, h: number, kind: SolidDef['kind'] = 'solid', mat: SolidDef['mat'] = 'metal'): SolidDef => ({ x, y, w, h, kind, mat });
const FLAT: LevelDef = {
  id: 'flat', name: 'FLAT', caption: 'FLAT', solids: [solid(-40, 286, 720, 60)],
  spawns: [{ x: 60, y: 286 }, { x: 580, y: 286 }, { x: 160, y: 286 }, { x: 480, y: 286 }],
  save: { x: 320, y: 286 }, saveAlts: [{ x: 100, y: 286 }], coreSpawns: [{ x: 320, y: 40 }], crates: [],
};
const make = (l: LevelDef, chars: CharId[], bare = true, extra: { seconds?: number; seed?: number } = {}): World => {
  const w = new World({ level: l, players: chars.map((char) => ({ char, bot: true })), seed: extra.seed ?? 1, countdown: 0, glitchPool: [], seconds: extra.seconds });
  if (bare) { w.crates = []; w.critters = []; w.cores = []; w.coreTimer = -1e9; }
  return w;
};
const run = (w: World, s: number, input: Partial<Input>[] = [], each?: () => void): void => {
  for (let i = 0; i < s * 60; i++) { w.step(w.players.map((_, k) => ({ ...noInput(), ...input[k] }))); w.drain(); each?.(); }
};
const crate = (id: number, x: number, y: number, s = 18): Crate => ({ id, x, y, w: s, h: s, s, vx: 0, vy: 0, scale: 1, angle: 0, grounded: false, groundId: -1, thrownBy: -1 });
const begin = (w: World, id: string): void => { const def = glitchById(id); w.active.push({ def, age: 0 }); def.start?.(w); };

describe('nobody is left stuck', () => {
  it('walks out from between two crates and the wall', () => {
    const w = make(FLAT, ['brick']), p = w.players[0];
    w.crates = [crate(900, 623, 277), crate(901, 621, 251)];
    Object.assign(p, { x: 633, y: 264, carrying: 3 });
    run(w, 1, [{ x: -1 }]);
    expect(p.x).toBeLessThan(600);
  });
  it('comes up past a crate that floats over a small pool', () => {
    const w = make({ ...FLAT, solids: [solid(-40, 286, 640, 60), solid(600, 290, 80, 56, 'liquid', 'water')] }, ['null']), p = w.players[0];
    w.crates = [crate(900, 610, 290)];
    Object.assign(p, { x: 612, y: 325 });
    run(w, 1.5);
    expect(p.y).toBeLessThan(300);
    run(w, 1, [{ x: -1, jump: true }]);
    expect(p.x).toBeLessThan(600);
  });
  it('lets a giant whose head meets the top bar keep its feet', () => {
    const w = make({ ...FLAT, solids: [solid(-40, 286, 720, 60), solid(100, 96, 120, 8, 'oneway')] }, ['brick']), p = w.players[0];
    w.players[0].scaleTo = 2.2; begin(w, 'scale'); p.scaleTo = 2.2;
    Object.assign(p, { x: 160, y: 60 }); run(w, 1.5);
    expect(p.scale).toBeCloseTo(2.2); expect(p.grounded).toBe(true); expect(p.y + p.h / 2).toBeLessThan(98);
  });
  it('is not bowled over again and again by the giant pigeon', () => {
    const w = new World({ level: FLAT, players: [{ char: 'brick', bot: true }], seed: 1, countdown: 0, glitchPool: [] });
    w.cores = []; w.coreTimer = -1e9; begin(w, 'scale'); run(w, 1.2);
    let hits = 0, was = 0;
    const p = w.players[0], c = w.critters[0];
    Object.assign(c, { x: 500, facing: 1, state: 'walk', stateT: 99 }); Object.assign(p, { x: 560, vx: 0 });
    run(w, 2.5, [], () => { if (p.stun > was) hits++; was = p.stun; });
    expect(hits).toBe(1);
  });
});

describe('fair play', () => {
  it('leaves time to get clear after a stun', () => {
    const w = make(FLAT, ['vex', 'brick']), [a, b] = w.players;
    expect(hitPlayer(w, b, a, 100, -100, 0.9)).toBe(true);
    let free = 0; run(w, 3, [], () => { if (a.stun <= 0 && a.invuln > 0) free++; });
    expect(free).toBeGreaterThan(40);
  });
  it('never puts anyone back on ground that is going or gone', () => {
    const w = make(level('rooftop'), CHAR_IDS);
    for (const s of w.solids) if (s.y > 240 && s.x < 500) { if (s.id % 2) s.fallIn = 0.5; else s.missing = 3; }
    for (let n = 0; n < 8; n++) for (const p of w.players) {
      p.stats.falls = n; p.dead = 1 / 120; w.step(w.players.map(noInput));
      const under = w.solids.find((s) => p.x > s.x && p.x < s.x + s.w && Math.abs(s.y - (p.y + 52)) < 26);
      const home = Math.abs(p.x - w.save.x) < 1;
      expect(home || (under && under.fallIn === Infinity && under.missing <= 0), `${p.x},${p.y}`).toBeTruthy();
    }
  });
  it('an impact shakes no core out of someone who was just hit', () => {
    const drop = (invuln: number) => {
      const w = make(FLAT, ['brick', 'zip']), [a, b] = w.players;
      begin(w, 'impact'); Object.assign(b, { x: 330, carrying: 2, invuln }); Object.assign(a, { x: 300, y: 150, vy: 430 });
      run(w, 0.1, [{}, {}]); w.save.x = 40; run(w, 0.3); return b.carrying;
    };
    expect(drop(0)).toBe(1); expect(drop(5)).toBe(2);
  });
  it('a core comes every few seconds, sooner in the last minute, and never more than five', () => {
    const count = (seconds: number) => { const w = make(level('yard'), ['vex'], false, { seconds }); w.cores = []; w.players[0].dead = 1e9; run(w, 15.2); return w.cores.length; };
    expect(count(300)).toBe(Math.floor(15.2 / CORE_EVERY)); expect(count(60.01)).toBeGreaterThan(count(300));
    const w = make(level('yard'), ['vex'], false); w.players[0].dead = 1e9; run(w, 60); expect(w.cores.length).toBe(5);
  });
});

describe('the four special moves', () => {
  /** What one press does to a rival 30 px in front (Zip: right below), and to the mover. */
  const strike = (char: CharId) => {
    const w = make(FLAT, [char, char === 'brick' ? 'vex' : 'brick']), [a, b] = w.players;
    Object.assign(a, { x: 200, y: char === 'zip' ? 200 : 264, facing: 1 }); Object.assign(b, { x: char === 'zip' ? 200 : 228, y: 264, carrying: 2 });
    if (char !== 'zip') run(w, 0.05);
    w.save.x = 600;
    const x = a.x, y = a.y, bx = b.x; let stun = 0, up = 0;
    run(w, 0.5, [{ act: true }], () => { stun = Math.max(stun, b.stun); up = Math.max(up, y - a.y); });
    return { moved: a.x - x, up, stun, shove: b.x - bx, got: a.carrying, left: b.carrying };
  };
  it('are all worth using, each in its own way', () => {
    const s = Object.fromEntries(CHAR_IDS.map((c) => [c, strike(c)])) as Record<CharId, ReturnType<typeof strike>>;
    for (const c of CHAR_IDS) { expect(s[c].stun, c).toBeGreaterThan(0.2); expect(s[c].left, c).toBeLessThan(2); }
    // The dash covers ground, the punch sends people flying, the flip climbs, the blink comes away with a core.
    expect(s.vex.moved).toBeGreaterThan(65); expect(s.brick.shove).toBeGreaterThan(80); expect(s.zip.up).toBeGreaterThan(60); expect(s.null.got).toBe(1); expect(s.null.moved).toBeGreaterThan(75);
    expect(s.brick.stun).toBeGreaterThan(Math.max(s.vex.stun, s.zip.stun, s.null.stun) * 1.5);
    expect(s.brick.moved).toBeLessThan(20); expect(s.zip.moved).toBeLessThan(20);
  });
});

describe('any number of rivals', { timeout: 60_000 }, () => {
  it.each([['vex', 'zip'], ['null', 'brick'], ['brick', 'zip', 'null'], ['vex', 'null', 'brick']] as CharId[][])('%s against %s plays to the end', (...chars) => {
    const who = chars.filter(Boolean);
    const w = new World({ level: level('harbour'), players: who.map((char) => ({ char, bot: true })), seed: 9, seconds: 100 }), bots = w.players.map((p) => new Bot(p.id));
    while (!w.over) { w.step(bots.map((b) => b.think(w))); w.drain(); }
    expect(w.crashed).toBe(true); expect(w.ranking().length).toBe(who.length);
    for (const p of w.players) { expect(p.banked, p.char).toBeGreaterThan(1); expect(Number.isFinite(p.x + p.y)).toBe(true); }
  });
  it('ties share a rank and leave no leader', () => {
    const w = make(FLAT, CHAR_IDS); [4, 7, 7, 1].forEach((n, i) => { w.players[i].banked = n; });
    expect(w.leader()).toBeNull(); expect(w.ranking().map((r) => [r.player.id, r.rank])).toEqual([[1, 1], [2, 1], [0, 3], [3, 4]]);
  });
});

describe('what the crash counts as a jump', () => {
  it('allows for ground close over the head and for islands riding apart', () => {
    expect(hopGap(0, [0, 0], 12)).toBeLessThan(hopGap(0) * 0.6); expect(hopGap(30, [0, 0], 12)).toBe(-1);
    expect(hopGap(50, [5, 3])).toBeLessThan(hopGap(50) - 5); expect(hopGap(66)).toBe(-1);
  });
  it('a death in the last minute never leads straight into another on falling ground', () => {
    const w = make(level('yard'), CHAR_IDS, true, { seconds: 60.01 });
    for (let i = 0; i < 59 * 60; i++) {
      w.step(w.players.map(noInput));
      for (const e of w.drain()) if (e.type === 'respawn') { const s = w.solids.find((q) => !q.gone && e.x > q.x && e.x < q.x + q.w && q.y > e.y && q.y - e.y < 90); expect(s && s.fallIn === Infinity).toBeTruthy(); }
      if (i % 240 === 0) for (const p of w.players) killPlayer(w, p);
    }
  });
});
