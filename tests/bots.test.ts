import { describe, expect, it } from 'vitest';
import { World } from '../src/sim/world.ts';
import { LEVELS } from '../src/sim/levels/index.ts';
import { CHAR_IDS, type CharId, type LevelDef, type SolidDef } from '../src/sim/types.ts';
import { Bot, type BotSkill } from '../src/bots/bot.ts';
import { runMatch, type SeatReport } from '../src/bots/lab.ts';
import { makeKit } from '../src/bots/arc.ts';
import { Nav, Trip, type Ledge } from '../src/bots/nav.ts';

const yard = LEVELS.find((l) => l.id === 'yard') ?? LEVELS[0];
const seats = (skill: BotSkill) => CHAR_IDS.map((char) => ({ char, skill }));
const ground = (x: number, y: number, w: number, h = 60): SolidDef => ({ x, y, w, h, kind: 'solid', mat: 'stone' });
const plank = (x: number, y: number, w: number): SolidDef => ({ x, y, w, h: 8, kind: 'oneway', mat: 'metal' });

/** Two quays with a channel of water, a hole at the far end and a jetty to hop along. */
const CHANNEL: LevelDef = {
  id: 'test-channel', name: 'CHANNEL', caption: '',
  solids: [
    ground(-40, 270, 230), { x: 190, y: 282, w: 180, h: 60, kind: 'liquid', mat: 'water' }, ground(190, 330, 180, 20), ground(370, 270, 150),
    ground(590, 270, 90), plank(240, 214, 90), plank(60, 206, 90), plank(400, 206, 90), plank(150, 146, 110), plank(330, 146, 100), plank(560, 206, 70),
  ],
  spawns: [{ x: 60, y: 270 }, { x: 480, y: 270 }, { x: 140, y: 270 }, { x: 420, y: 270 }],
  save: { x: 440, y: 270 }, saveAlts: [{ x: 100, y: 270 }],
  coreSpawns: [{ x: 30, y: 247 }, { x: 285, y: 190 }, { x: 105, y: 183 }, { x: 205, y: 123 }, { x: 380, y: 123 }, { x: 625, y: 247 }, { x: 595, y: 183 }],
  crates: [{ x: 160, y: 260, s: 16 }],
};
/** A tall stack of solid blocks beside a shaft, with ledges up one side. */
const STACK: LevelDef = {
  id: 'test-stack', name: 'STACK', caption: '',
  solids: [
    ground(-40, 290, 400), ground(430, 290, 250), ground(80, 230, 70), ground(80, 170, 40, 60), ground(500, 228, 90, 62), ground(500, 166, 45, 62),
    plank(180, 178, 90), plank(300, 228, 90), plank(300, 118, 100), plank(420, 172, 80), plank(140, 112, 90), plank(520, 104, 80),
  ],
  spawns: [{ x: 40, y: 290 }, { x: 620, y: 290 }, { x: 200, y: 290 }, { x: 460, y: 290 }],
  save: { x: 240, y: 290 }, saveAlts: [{ x: 620, y: 290 }],
  coreSpawns: [{ x: 350, y: 95 }, { x: 100, y: 147 }, { x: 560, y: 81 }, { x: 345, y: 205 }, { x: 620, y: 267 }, { x: 185, y: 89 }, { x: 460, y: 149 }],
  crates: [{ x: 300, y: 280, s: 18 }],
};

const total = (s: SeatReport[]) => s.reduce((n, q) => n + q.banked, 0);

describe('the map bots read', () => {
  const mapFor = (level: LevelDef, char: CharId, reversed = false) => {
    const w = new World({ level, seed: 1, players: [{ char, bot: true }], glitchPool: ['gravity'] });
    if (reversed) { w.startGlitch(w.pool[0]); w.players[0].gdir = -1; }
    const nav = Nav.build(w, makeKit(char, 1, reversed ? -1 : 1, 1, 1), w.players[0]);
    while (!nav.grow(9));
    return nav;
  };
  const reach = (nav: Nav, from: Ledge) => {
    const trip = new Trip(nav, [{ l: from, x: (from.x0 + from.x1) / 2, t: 0, how: null, aim: 0 }], () => 0);
    return nav.ledges.filter((l) => l === from || trip.time({ l, x: (l.x0 + l.x1) / 2, extra: 0, do: 'stand' }) < Infinity);
  };
  for (const char of CHAR_IDS) for (const level of [yard, CHANNEL, STACK]) {
    it(`${char} finds a way to every core and home again on ${level.id}`, () => {
      const nav = mapFor(level, char);
      const start = nav.under(level.save.x, level.save.y - 6)!;
      const got = reach(nav, start);
      for (const c of level.coreSpawns) {
        const l = nav.under(c.x, c.y)!;
        expect(got.includes(l), `core at ${c.x},${c.y}`).toBe(true);
        expect(reach(nav, l).includes(start), `back from ${c.x},${c.y}`).toBe(true);
      }
    });
  }
  it('stands on undersides and the top bar when gravity is reversed', () => {
    const nav = mapFor(yard, 'brick', true);
    expect(nav.ledges.some((l) => l.id === 0 && l.y === 0)).toBe(true);
    expect(nav.ledges.filter((l) => l.y < 0).length).toBeGreaterThan(4);
  });
  it('gives Vex walls to kick off, Zip a second jump and Null a float', () => {
    const PIT: LevelDef = { ...STACK, solids: [ground(-40, 290, 200), ground(160, 170, 60, 180), ground(420, 290, 260)], crates: [] };
    expect(mapFor(PIT, 'vex').edges.some((e) => e.how === 'wall')).toBe(true);
    expect(mapFor(PIT, 'brick').edges.some((e) => e.b.y === 170 && e.a.y === 290)).toBe(false);
    expect(mapFor(PIT, 'zip').edges.some((e) => e.how === 'double' || e.how === 'flip')).toBe(true);
    expect(mapFor(PIT, 'null').edges.some((e) => e.how === 'float')).toBe(true);
  });
});

describe('bots in a match', { timeout: 60_000 }, () => {
  it('are deterministic and leave the match rng alone', () => {
    const go = () => {
      const w = new World({ level: yard, seed: 5, seconds: 60, players: CHAR_IDS.map((char) => ({ char, bot: true })) });
      const bots = w.players.map((p) => new Bot(p.id, 'hard'));
      const next = w.rng.next.bind(w.rng);
      let thinking = false;
      w.rng.next = () => { if (thinking) throw new Error('a bot drew from world.rng'); return next(); };
      while (!w.over) { thinking = true; const i = bots.map((b) => b.think(w)); thinking = false; w.step(i); }
      return w.players.map((p) => [p.banked, p.x, p.y]);
    };
    expect(go()).toEqual(go());
  });

  it('play full matches on the yard without getting stuck or jittering', () => {
    const rs = [1, 2].map((seed) => runMatch({ level: yard, seed, seats: seats('normal') }));
    for (const r of rs) {
      expect(total(r.seats)).toBeGreaterThan(35);
      for (const s of r.seats) {
        expect(s.banked, s.char).toBeGreaterThan(3);
        // Two rivals' magnets and backwards controls can hold somebody for three seconds or so, pushing all the while.
        expect(s.stuck, `${s.char} ${s.stuckAt}`).toBeLessThan(4);
        expect(s.jitter, s.char).toBeLessThan(45);
      }
    }
    // Generous: other work shares this machine. The lab reports the real figure.
    expect(rs[1].microseconds).toBeLessThan(400);
  });

  // Each of these once held a bot for 4 to 17 seconds: echoes under a ceiling, ice in slow time, the rim of a Pin,
  // and bouncing on the spot on an elastic floor.
  it.each([['yard', 104], ['market', 111], ['market', 109], ['harbour', 9], ['tower', 1], ['tower', 504], ['warehouse', 503]] as const)('keep moving under stacked glitches (%s, seed %i)', (id, seed) => {
    const r = runMatch({ level: LEVELS.find((l) => l.id === id)!, seed, seats: seats('normal') });
    for (const s of r.seats) expect(s.stuck, `${s.char} ${s.stuckAt}`).toBeLessThan(3.2);
  });

  for (const level of [CHANNEL, STACK]) it(`cope with ${level.id}, which they have never seen`, () => {
    const r = runMatch({ level, seed: 3, seconds: 120, seats: seats('normal') });
    expect(total(r.seats)).toBeGreaterThan(10);
    for (const s of r.seats) expect(s.stuck, `${s.char} ${s.stuckAt}`).toBeLessThan(5.5);
  });

  it('hard beats easy', () => {
    let won = 0;
    CHAR_IDS.forEach((_, i) => {
      const r = runMatch({ level: yard, seed: 40 + i, seconds: 120, seats: CHAR_IDS.map((char, j) => ({ char, skill: i % 2 === j % 2 ? 'hard' : 'easy' })) });
      const sum = (k: BotSkill) => total(r.seats.filter((s) => s.skill === k));
      if (sum('hard') > sum('easy')) won++;
    });
    expect(won).toBeGreaterThanOrEqual(3);
  });

  it('notice mirrored controls after a moment, and notice when they are put right', () => {
    const w = new World({ level: yard, seed: 2, seconds: 60, glitchPool: [], countdown: 0, players: [{ char: 'vex', bot: true }] });
    const b = new Bot(0, 'normal');
    const run = (ticks: number, mirrored: boolean) => { const n = w.players[0].banked; for (let i = 0; i < ticks; i++) { const q = b.think(w); w.step([mirrored ? { ...q, x: -q.x } : q]); } return w.players[0].banked - n; };
    expect(run(600, false)).toBeGreaterThan(0);
    expect(run(1200, true)).toBeGreaterThan(1);
    expect(run(900, false)).toBeGreaterThan(1);
  });
});
