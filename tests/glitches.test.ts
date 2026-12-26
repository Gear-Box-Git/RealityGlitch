import { describe, expect, it } from 'vitest';
import { World } from '../src/sim/world.ts';
import { LEVELS } from '../src/sim/levels/index.ts';
import { CHAR_IDS, WORLD_H, WORLD_W, noInput, type Body, type Input, type LevelDef, type SimEvent, type SolidDef } from '../src/sim/types.ts';
import { GLITCHES, glitchById } from '../src/sim/glitches.ts';
import { embedded } from '../src/sim/physics.ts';
import { Rng } from '../src/sim/rng.ts';
import { Bot } from '../src/bots/bot.ts';

const IDS = GLITCHES.map((g) => g.id);
/** A plain symmetrical stage that never changes, so rule tests do not depend on level art. */
const YARD: LevelDef = {
  id: 'yard', name: 'PLAIN', caption: 'PLAIN',
  solids: [
    { x: -40, y: 286, w: 720, h: 60, kind: 'solid', mat: 'stone' },
    { x: 60, y: 222, w: 120, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 460, y: 222, w: 120, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 220, y: 158, w: 200, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 20, y: 158, w: 90, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 530, y: 158, w: 90, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 130, y: 96, w: 90, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 420, y: 96, w: 90, h: 8, kind: 'oneway', mat: 'metal' },
  ],
  spawns: [{ x: 100, y: 286 }, { x: 540, y: 286 }, { x: 190, y: 286 }, { x: 450, y: 286 }],
  save: { x: 320, y: 286 },
  saveAlts: [{ x: 320, y: 158 }, { x: 80, y: 286 }, { x: 560, y: 286 }],
  coreSpawns: [{ x: 65, y: 135 }, { x: 575, y: 135 }, { x: 175, y: 72 }, { x: 465, y: 72 }, { x: 320, y: 135 }, { x: 40, y: 262 }, { x: 600, y: 262 }],
  crates: [{ x: 230, y: 276, s: 18 }, { x: 410, y: 278, s: 14 }, { x: 90, y: 210, s: 14 }],
};
const solid = (x: number, y: number, w: number, h: number, kind: SolidDef['kind'] = 'solid', mat: SolidDef['mat'] = 'metal'): SolidDef => ({ x, y, w, h, kind, mat });
/** A harbour in miniature: stone pier, water, a hole, a low tunnel, walls and platforms. */
const TRICKY = {
  ...YARD, id: 'tricky',
  solids: [
    solid(-40, 270, 240, 80, 'solid', 'stone'), solid(200, 286, 180, 70, 'liquid', 'water'), solid(440, 270, 240, 80, 'solid', 'stone'),
    solid(470, 190, 150, 20, 'solid', 'stone'), solid(90, 206, 80, 8, 'oneway'), solid(240, 206, 90, 8, 'oneway'), solid(250, 140, 120, 14, 'solid', 'stone'),
    solid(40, 140, 100, 8, 'oneway'), solid(440, 130, 80, 8, 'oneway'), solid(600, 216, 12, 54, 'solid', 'metal'),
  ],
  spawns: [{ x: 40, y: 270 }, { x: 560, y: 270 }, { x: 120, y: 270 }, { x: 460, y: 270 }], save: { x: 80, y: 270 }, saveAlts: [{ x: 300, y: 140 }, { x: 500, y: 190 }],
  coreSpawns: [{ x: 90, y: 118 }, { x: 480, y: 108 }, { x: 310, y: 118 }, { x: 540, y: 168 }, { x: 540, y: 248 }], crates: [{ x: 130, y: 250, s: 18 }, { x: 520, y: 250, s: 14 }, { x: 290, y: 120, s: 16 }],
};

function make(level = YARD, seed = 1, extra: Partial<ConstructorParameters<typeof World>[0]> = {}): World {
  return new World({ level, players: CHAR_IDS.map((char) => ({ char, bot: true })), seed, countdown: 0, glitchPool: [], ...extra });
}
/** Start glitches whatever the clock says about stack size. */
function begin(w: World, ...ids: string[]): void {
  for (const id of ids) { const def = glitchById(id); w.active.push({ def, age: 0 }); def.start?.(w); }
}
const run = (w: World, s: number, input: Partial<Input>[] = [], each?: (w: World) => void): SimEvent[] => {
  const ev: SimEvent[] = [];
  for (let i = 0; i < s * 60; i++) { w.step(w.players.map((_, k) => ({ ...noInput(), ...input[k] }))); ev.push(...w.drain()); each?.(w); }
  return ev;
};
/** One rival alone at a spot, with nothing else about. */
function solo(char: (typeof CHAR_IDS)[number] = 'vex', x = 250, y = 264, level = YARD): World {
  const w = make(level, 1, { players: [{ char, bot: false }] });
  w.crates = []; w.critters = []; w.cores = []; w.coreTimer = -1e9;
  Object.assign(w.players[0], { x, y });
  run(w, 0.2);
  return w;
}
const total = (w: World) => w.cores.length + w.players.reduce((n, p) => n + p.carrying + p.banked, 0);

/** Wild button mashing: it gets into more corners than a sensible bot. */
class Masher {
  private i = noInput();
  constructor(private r: Rng) {}
  think(): Input {
    const r = this.r;
    if (r.next() < 0.04) this.i.x = r.int(3) - 1;
    if (r.next() < 0.03) this.i.y = r.int(3) - 1;
    if (r.next() < 0.1) this.i.jump = !this.i.jump;
    this.i.act = r.next() < 0.03; this.i.pin = r.next() < 0.002;
    return { ...this.i };
  }
}

function stress(ids: string[], level: typeof YARD, seed: number, mash: boolean, seconds = 20): void {
  const w = make(level, seed);
  const brains = w.players.map((p) => (mash ? new Masher(new Rng(seed * 31 + p.id)) : new Bot(p.id)));
  const stuck = new Map<object, number>(), tag = `${ids.join('+')} on ${level.id} seed ${seed}`;
  w.drain();
  let count = total(w);
  const tick = () => {
    w.step(brains.map((b) => b.think(w)));
    for (const e of w.drain()) {
      if (e.type === 'corespawn') count++;
      if (e.type === 'glitchfx' && e.id === 'corelost') count--;
      if (e.type === 'fall') count -= e.n ?? 0;
    }
    if (total(w) !== count) throw new Error(`${tag}: ${total(w)} cores, expected ${count}, at ${w.time.toFixed(2)}`);
    const bodies: Body[] = [...w.players.filter((p) => p.dead <= 0), ...w.crates, ...w.critters];
    for (const c of w.cores) if (c.loose) bodies.push(Object.assign(c as unknown as Body, { w: 10, h: 12 }));
    for (const b of bodies) {
      if (!Number.isFinite(b.x + b.y + b.vx + b.vy + b.w + b.h)) throw new Error(`${tag}: not finite`);
      if (b.x < -1 || b.x > WORLD_W + 1 || b.y < 0) throw new Error(`${tag}: out of the frame at ${b.x},${b.y}`);
      const n = embedded(w, b, 1.5) ? (stuck.get(b) ?? 0) + 1 : 0;
      stuck.set(b, n);
      if (n > 60) throw new Error(`${tag}: embedded at ${b.x},${b.y} size ${b.w}x${b.h}, ${w.time.toFixed(2)} s`);
    }
  };
  for (let i = 0; i < 30; i++) tick();
  begin(w, ...ids);
  for (let i = 0; i < seconds * 60; i++) tick();
  for (const id of ids) w.endGlitch(id);
  for (let i = 0; i < 120; i++) tick();
  clean(w, tag);
}
function clean(w: World, tag: string): void {
  const at = (what: string, v: unknown, want: unknown) => { if (JSON.stringify(v) !== JSON.stringify(want)) throw new Error(`${tag}: ${what} left at ${JSON.stringify(v)}`); };
  at('active', w.active.length, 0); at('echoes', w.echoes.length, 0); at('doubles', w.doubles.length, 0); at('bands', w.timeBands.length, 0);
  at('tilt', w.tilt, 0); at('pole', w.magnetPole, 0); at('swap plan', w.bodySwapTo, []); at('ghosts', w.rewindTo, []); at('hop', w.saveNext, null);
  for (const t of [w.bodySwapIn, w.rewindIn, w.saveHopIn, w.tiltFlipIn, w.magnetFlipIn]) if (t !== Infinity) throw new Error(`${tag}: a timer is still running`);
  at('missing', w.solids.filter((s) => s.missing > 0 || s.missIn !== Infinity).length, 0);
  at('sizes', w.players.map((p) => p.dead > 0 || (p.scale === 1 && p.w === 14 && p.h === 44)), w.players.map(() => true));
  at('pigeon', w.critters.map((c) => c.scale), [1]);
  at('gravity', w.players.every((p) => p.gdir === 1), true);
  at('fear', w.cores.every((c) => c.fear === 0), true);
  at('save', [w.save.x, w.save.y], [w.level.save.x, w.level.save.y]);
}

describe('glitch catalogue', () => {
  it('has at least sixteen, with unique ids and drawable text', () => {
    expect(IDS.length).toBeGreaterThanOrEqual(16);
    expect(new Set(IDS).size).toBe(IDS.length);
    for (const g of GLITCHES) { expect(g.caption).toMatch(/^[A-Z0-9 .,:/\-+!?']{4,24}$/); expect(g.hint).toMatch(/^[A-Z0-9 .,:/\-+!?']{8,46}$/); }
  });
});

describe('every combination is safe', () => {
  it.each(IDS)('%s alone', (id) => {
    stress([id], YARD, 3, false); LEVELS.forEach((l, k) => stress([id], l, 20 + k, k % 2 > 0, 12)); stress([id], TRICKY, 4, false); stress([id], TRICKY, 5, true, 30);
  });
  it('all pairs', () => {
    let n = 0;
    for (let a = 0; a < IDS.length; a++) for (let b = a + 1; b < IDS.length; b++) { n++; stress([IDS[a], IDS[b]], n % 3 ? TRICKY : YARD, n, n % 4 !== 0); }
    expect(n).toBe((IDS.length * (IDS.length - 1)) / 2);
  }, 60000);
  it('eighty triples', () => {
    const r = new Rng(99);
    for (let n = 0; n < 80; n++) stress(r.shuffle([...IDS]).slice(0, 3), n % 4 ? TRICKY : YARD, 500 + n, n % 3 !== 0);
  }, 60000);
  it('survives the crash with a full stack', () => {
    const r = new Rng(5);
    for (let n = 0; n < 6; n++) {
      const w = make(n % 2 ? TRICKY : YARD, n, { glitchPool: undefined, seconds: 90 }), m = w.players.map((p) => new Masher(new Rng(r.int(1e9) + p.id)));
      while (!w.over) {
        w.step(m.map((b) => b.think())); w.drain();
        for (const p of w.players) if (!Number.isFinite(p.x + p.y)) throw new Error('not finite');
        const on = w.solids.find((s) => s.id === w.save.solidId);
        if (!on || on.gone || on.missing > 0) throw new Error(`Save Point lost its footing at ${w.time}`);
      }
    }
  }, 60000);
});

describe('a Pin switches every glitch off', () => {
  it.each(IDS)('%s', (id) => {
    const go = (on: boolean) => {
      const w = make(TRICKY, 8), m = w.players.map((p) => new Masher(new Rng(70 + p.id)));
      w.rng.next = () => 0.37; w.inPin = () => true;
      if (on) begin(w, id);
      const track: number[] = [];
      for (let i = 0; i < 900; i++) {
        w.step(m.map((b) => b.think())); w.drain();
        if (i % 30 === 0) track.push(w.save.x, w.save.y, ...[...w.players, ...w.cores, ...w.crates, ...w.critters].flatMap((b) => [b.x, b.y]), ...w.players.flatMap((p) => [p.carrying, p.banked, p.scale]));
      }
      return track;
    };
    expect(go(true)).toEqual(go(false));
  });
});

describe('each rule really changes', () => {
  it('gravity: rivals, crates, cores and the pigeon all go to the ceiling', () => {
    const w = make(); w.cores.forEach((c) => { c.loose = true; c.lock = 99; });
    begin(w, 'gravity'); run(w, 2.5);
    for (const b of [...w.players, ...w.crates, ...w.critters]) expect(b.y).toBeLessThan(260);
    expect(w.players.every((p) => p.gdir === -1 && p.grounded)).toBe(true);
    expect(w.crates.every((c) => c.grounded)).toBe(true);
    w.endGlitch('gravity'); run(w, 1.5);
    expect(w.players.every((p) => p.gdir === 1 && p.grounded)).toBe(true);
  });
  it('scale: one giant, one tiny, and a giant pigeon that shoves rivals and can be ridden', () => {
    const w = make(); begin(w, 'scale'); run(w, 1.2);
    const s = w.players.map((p) => p.scale).sort();
    expect(s[0]).toBe(0.5); expect(s[3]).toBe(2.2);
    const c = w.critters[0], v = w.players[0];
    expect(c.scale).toBe(5.5); expect(c.h).toBeGreaterThan(70);
    // Riding.
    for (const p of w.players.slice(1)) p.x = 20;
    w.crates = [];
    Object.assign(c, { x: 300, facing: 1, state: 'walk', stateT: 9 });
    Object.assign(v, { x: 290, y: 150, vx: 0, vy: 0, invuln: 0, stun: 0 });
    run(w, 0.8); expect(v.groundId).toBe(c.id);
    const x0 = v.x, cx = c.x; run(w, 1); expect(c.x - cx).toBeGreaterThan(30); expect(v.x - x0).toBeCloseTo(c.x - cx, 0);
    // In its way.
    Object.assign(v, { x: c.x + 60, y: 286 - v.h / 2, vx: 0, vy: 0 });
    const ev = run(w, 1);
    expect(ev.some((e) => e.type === 'glitchfx' && e.id === 'boop')).toBe(true);
  });
  it('scale: a giant waits for headroom instead of growing into a ceiling', () => {
    const low = { ...YARD, solids: [solid(-40, 286, 720, 60), solid(200, 220, 100, 16)] };
    const w = solo('brick', 250, 264, low); w.players[0].scaleTo = 2.2; begin(w, 'scale'); w.players[0].scaleTo = 2.2;
    run(w, 1); expect(w.players[0].scale).toBeLessThan(1.3); expect(embedded(w, w.players[0])).toBeNull();
    run(w, 2, [{ x: 1 }]); expect(w.players[0].scale).toBe(2.2);
  });
  it('swap: stone swallows, water carries, and ending it spits you out on top', () => {
    const w = solo('brick', 100, 240, TRICKY); begin(w, 'swap'); run(w, 2);
    const p = w.players[0]; expect(p.wet).toBe(true); expect(p.y + p.h / 2).toBeGreaterThan(285);
    w.endGlitch('swap'); run(w, 0.3); expect(p.y + p.h / 2).toBeCloseTo(270, 0); expect(p.grounded).toBe(true);
    const v = solo('vex', 280, 264, TRICKY); Object.assign(v.players[0], { x: 280, y: 255 }); begin(v, 'swap'); run(v, 1); expect(v.players[0].grounded).toBe(true); expect(v.players[0].wet).toBe(false);
  });
  it('swap: a swimmer can still reach the next tier', () => {
    for (const char of CHAR_IDS) {
      const w = solo(char, 100, 264); begin(w, 'swap'); run(w, 1);
      let best = 999; run(w, 0.9, [{ jump: true }], (q) => { best = Math.min(best, q.players[0].y + 22); });
      expect(best, char).toBeLessThanOrEqual(222);
    }
  });
  it('echo: jumps and down-jumps leave steps that hold', () => {
    const w = solo(); begin(w, 'echo');
    run(w, 0.9, [{ jump: true }]); const p = w.players[0];
    expect(w.echoes.length).toBe(1); expect(p.grounded).toBe(true); expect(p.y + 22).toBeLessThan(250);
    run(w, 0.1); run(w, 0.1, [{ y: 1, jump: true }]); expect(w.echoes.length).toBe(2); expect(p.vy).toBeGreaterThanOrEqual(0);
    // Climb three high by jumping on the spot.
    for (let i = 0; i < 2; i++) { run(w, 0.1); run(w, 0.9, [{ jump: true }]); }
    expect(p.y + 22).toBeLessThan(180);
  });
  it('leak: jumps go much higher, and with reversed gravity the rise is gentle', () => {
    const peak = (on: boolean) => { const w = solo('vex', 200); if (on) begin(w, 'leak'); let y = 999; run(w, 1, [{ jump: true }], (q) => { y = Math.min(y, q.players[0].y); }); return 264 - y; };
    expect(peak(true)).toBeGreaterThan(peak(false) * 1.9);
    const rise = (...ids: string[]) => { const w = solo('vex', 200); begin(w, ...ids); run(w, 0.4); return 264 - w.players[0].y; };
    expect(rise('gravity', 'leak')).toBeGreaterThan(8); expect(rise('gravity', 'leak')).toBeLessThan(rise('gravity') * 0.6);
  });
  it('ice: a runner keeps going', () => {
    const slide = (on: boolean) => { const w = solo('vex', 150); if (on) begin(w, 'ice'); run(w, 0.8, [{ x: 1 }]); const x = w.players[0].x; run(w, 1); return w.players[0].x - x; };
    expect(slide(false)).toBeLessThan(20); expect(slide(true)).toBeGreaterThan(80);
  });
  it('bounce: landing throws you up, holding down stops it', () => {
    const w = solo('brick', 250, 160); w.players[0].y = 200; w.players[0].grounded = false; begin(w, 'bounce');
    const n = run(w, 3).filter((e) => e.type === 'glitchfx' && e.id === 'bounce').length; expect(n).toBeGreaterThanOrEqual(3);
    run(w, 1, [{ y: 1 }]); expect(w.players[0].grounded).toBe(true); expect(Math.abs(w.players[0].vy)).toBeLessThan(1);
  });
  it('edges: out on the left, in on the right, and up from a hole', () => {
    const w = solo('vex', 30); begin(w, 'edges'); run(w, 0.5, [{ x: -1 }]); expect(w.players[0].x).toBeGreaterThan(400);
    const h = solo('vex', 410, 250, TRICKY); Object.assign(h.players[0], { x: 410, y: 250 }); begin(h, 'edges');
    const ev = run(h, 1.2); expect(ev.some((e) => e.type === 'fall')).toBe(false); expect(ev.some((e) => e.type === 'glitchfx' && e.id === 'wrap')).toBe(true);
  });
  it('mirror: left is right', () => { const w = solo(); begin(w, 'mirror'); run(w, 0.5, [{ x: 1 }]); expect(w.players[0].x).toBeLessThan(200); });
  it('tilt: an idle rival slides, then slides back', () => {
    const w = solo('brick', 320); begin(w, 'tilt'); run(w, 3); const a = w.players[0].x - 320; expect(Math.abs(a)).toBeGreaterThan(60);
    const x = w.players[0].x; run(w, 6); expect((w.players[0].x - x) * a).toBeLessThan(0);
  });
  it('time: the fast stripe is about three times the slow one', () => {
    const go = (rate: number) => { const w = solo('vex', 320); begin(w, 'time'); const b = w.timeBands.find((q) => (rate > 1 ? q.rate > 1 : q.rate < 1) && q.w > 150)!; w.players[0].x = b.x + 60; const x = w.players[0].x; run(w, 0.4, [{ x: 1 }]); return w.players[0].x - x; };
    expect(go(1.5)).toBeGreaterThan(go(0.5) * 2.5);
    const w = make(); begin(w, 'time'); run(w, 7); expect(w.timeBands.reduce((n, b) => n + b.w, 0)).toBeCloseTo(WORLD_W);
  });
  it('magnet: rivals come together, then fly apart', () => {
    const w = make(YARD, 1, { players: CHAR_IDS.slice(0, 2).map((char) => ({ char, bot: true })) }); w.crates = []; w.critters = [];
    Object.assign(w.players[0], { x: 260 }); Object.assign(w.players[1], { x: 380 });
    const gap = () => Math.abs(w.players[0].x - w.players[1].x);
    begin(w, 'magnet'); run(w, 3.8); expect(gap()).toBeLessThan(30); run(w, 3); expect(gap()).toBeGreaterThan(100);
  });
  it('bodies: everyone takes the next one\'s place, as announced', () => {
    const w = make(); w.crates = []; w.critters = []; begin(w, 'bodies'); run(w, 5.9);
    const plan = [...w.bodySwapTo], at = w.players.map((p) => p.x); run(w, 0.2);
    w.players.forEach((p, i) => expect(p.x).toBeCloseTo(at[plan[i]], 0)); expect(new Set(plan).size).toBe(4);
  });
  it('rewind: back to where the ghost stands, cores kept', () => {
    const w = solo('vex', 120); w.save.y = 40; begin(w, 'rewind'); run(w, 3.05); const g = w.rewindTo[0]!; expect(g.x).toBeCloseTo(120, 0);
    w.players[0].carrying = 1; run(w, 1.85, [{ x: 1 }]); expect(w.players[0].x).toBeGreaterThan(300); run(w, 0.2); expect(w.players[0].x).toBeCloseTo(120, 0); expect(w.players[0].carrying).toBe(1);
  });
  it('copy: a double grabs a core on the far side', () => {
    const w = solo('zip', 120); begin(w, 'copy');
    w.cores.push({ id: 900, x: 520, y: 262, vx: 0, vy: 0, loose: false, age: 0, lock: 0, spawn: 6, grounded: false, fear: 0, runDir: 1, runT: 0 });
    run(w, 0.1); expect(w.players[0].carrying).toBe(1); expect(w.doubles[0].x).toBeCloseTo(520, 0);
  });
  it('copy: a special move bursts a double for a while', () => {
    const w = make(YARD, 1, { players: CHAR_IDS.slice(0, 2).map((char) => ({ char, bot: true })) }); w.critters = []; w.crates = []; const [a, b] = w.players;
    Object.assign(b, { x: 140 }); Object.assign(a, { x: 470, facing: 1 }); begin(w, 'copy'); run(w, 0.2);
    const ev = run(w, 0.3, [{ act: true }]); expect(ev.some((e) => e.type === 'glitchfx' && e.id === 'pop')).toBe(true); expect(w.doubles[1].off).toBeGreaterThan(3); expect(b.stun).toBe(0);
  });
  it('gravity: the ceiling is not a trap', () => {
    for (const char of CHAR_IDS) { const w = solo(char, 175, 22); begin(w, 'gravity'); run(w, 0.4); const ground = new Set<number>(); run(w, 1.2, [{ jump: true }], (q) => { ground.add(q.players[0].groundId); }); expect([...ground].some((g) => g > 0), char).toBe(true); }
  });
  it('tag: a touch moves one core and only one', () => {
    const w = make(YARD, 1, { players: CHAR_IDS.slice(1, 3).map((char) => ({ char, bot: true })) }); w.critters = []; w.crates = []; const [a, b] = w.players;
    Object.assign(a, { x: 400, carrying: 3 }); Object.assign(b, { x: 402 }); begin(w, 'tag');
    run(w, 0.5); expect([a.carrying, b.carrying]).toEqual([2, 1]);
  });
  it('stomp: landing on a head bounces you and frees a core', () => {
    const w = make(YARD, 1, { players: CHAR_IDS.slice(0, 2).map((char) => ({ char, bot: true })) }); w.critters = []; w.crates = []; const [a, b] = w.players;
    Object.assign(b, { x: 240, carrying: 2 }); Object.assign(a, { x: 242, y: 180 }); begin(w, 'stomp');
    const ev = run(w, 0.5); expect(ev.some((e) => e.type === 'glitchfx' && e.id === 'stomp')).toBe(true); expect(b.carrying).toBe(1); expect(a.y).toBeLessThan(200);
  });
  it('impact: a landing throws a neighbour', () => {
    const w = make(YARD, 1, { players: CHAR_IDS.slice(0, 2).map((char) => ({ char, bot: true })) }); w.critters = []; w.crates = []; const [a, b] = w.players;
    Object.assign(b, { x: 280 }); Object.assign(a, { x: 240, y: 190 }); begin(w, 'impact'); let up = 999;
    run(w, 0.9, [], () => { up = Math.min(up, b.y); }); expect(up).toBeLessThan(255); expect(b.x).toBeGreaterThan(290);
  });
  it('awake: a core runs from a rival, slower than any of them', () => {
    const w = solo('brick', 200);
    w.cores.push({ id: 900, x: 260, y: 270, vx: 0, vy: 0, loose: false, age: 0, lock: 0, spawn: 0, grounded: false, fear: 0, runDir: 1, runT: 0 });
    begin(w, 'awake'); run(w, 0.8); expect(w.cores[0].x).toBeGreaterThan(290); expect(w.cores[0].fear).toBeGreaterThan(0);
    run(w, 6, [{ x: 1 }]); expect(w.players[0].carrying).toBe(1);
  });
  it('lost: the Save Point hops where it said it would, a Pin holds it, and it comes home', () => {
    const w = make(); begin(w, 'lost'); run(w, 2.5); const n = w.saveNext!; run(w, 1);
    expect([w.save.x, w.save.y]).toEqual([n.x, n.y]); expect(n.x === 320 && n.y === 286).toBe(false);
    w.inPin = () => true; run(w, 9); expect([w.save.x, w.save.y]).toEqual([n.x, n.y]);
    w.endGlitch('lost'); expect([w.save.x, w.save.y]).toEqual([320, 286]);
  });
  it('missing: platforms warn, drop out and return, never more than half of them', () => {
    const w = make(); begin(w, 'missing'); let most = 0, warned = 0;
    const ev = run(w, 15, [], () => { most = Math.max(most, w.solids.filter((s) => s.missing > 0).length); warned = Math.max(warned, w.solids.filter((s) => s.missIn < 1).length); });
    expect(warned).toBeGreaterThan(0); expect(most).toBeGreaterThan(0); expect(most).toBeLessThanOrEqual(4);
    expect(ev.filter((e) => e.type === 'glitchfx' && e.id === 'loaded').length).toBeGreaterThan(3);
  });
});

describe('core physics', () => {
  it('a rider goes with a pushed crate', () => {
    const w = solo('vex', 300); w.crates.push({ id: 800, x: 300, y: 270, w: 30, h: 30, s: 30, vx: 0, vy: 0, scale: 1, angle: 0, grounded: false, groundId: -1, thrownBy: -1 });
    Object.assign(w.players[0], { y: 220 }); run(w, 0.5); expect(w.players[0].groundId).toBe(800);
    w.crates[0].vx = 200; const x = w.players[0].x, c = w.crates[0].x; run(w, 0.4); expect(w.crates[0].x - c).toBeGreaterThan(10); expect(w.players[0].x - x).toBeCloseTo(w.crates[0].x - c, 0);
  });
  it('fast bodies do not pass through a thin wall', () => {
    const w = solo('vex', 200, 264, { ...YARD, solids: [solid(-40, 286, 720, 60), solid(260, 200, 3, 86)] });
    begin(w, 'time'); w.players[0].vx = 430; run(w, 0.6, [{ x: 1, act: true }]); expect(w.players[0].x).toBeLessThan(260);
  });
  it('a falling crate never traps or teleports the rival under it', () => {
    const w = solo('null', 300); w.crates.push({ id: 800, x: 303, y: 150, w: 18, h: 18, s: 18, vx: 0, vy: 0, scale: 1, angle: 0, grounded: false, groundId: -1, thrownBy: -1 });
    let last = w.players[0].x, jump = 0; run(w, 2, [], () => { jump = Math.max(jump, Math.abs(w.players[0].x - last)); last = w.players[0].x; });
    expect(jump).toBeLessThan(4); expect(w.players[0].y).toBeCloseTo(264, 0); expect(w.players[0].y).toBeLessThan(WORLD_H);
  });
  it('the pigeon keeps walking the ground, harmless and small', () => {
    const w = make(); run(w, 40); const c = w.critters[0]; expect(c.scale).toBe(1); expect(c.y).toBeGreaterThan(260); expect(w.players.every((p) => p.stats.falls === 0 && p.lastHitBy < 0)).toBe(true);
  });
});
