import {
  CHAR_IDS, CORE_EVERY, CORE_EVERY_CRASH, CORES_ABOUT, CRASH_SECONDS, GLITCH_EVERY, GLITCH_WARNING, MATCH_SECONDS, PIN_SECONDS, TICK, WORLD_H, WORLD_W, noInput,
  type Body, type CharId, type Core, type Crate, type Echo, type Input, type LevelDef, type Pin, type Player,
  type Critter, type Double, type FxId, type SavePoint, type SimEvent, type Solid, type TimeBand, type Vec,
} from './types.ts';
import { Rng } from './rng.ts';
import { BODY_H, BODY_W } from './chars.ts';
import { GLITCHES, glitchById, type GlitchDef } from './glitches.ts';
import { stepPlayer, killPlayer } from './player.ts';
import { stepCores, stepCrates } from './objects.ts';
import { makePigeon, stepCritters } from './critters.ts';
import { stepContacts } from './contact.ts';
import { rateAt } from './rules.ts';
import { carry } from './physics.ts';
import { startCrash, stepCrash, type CrashState } from './crash.ts';

const CALM = { grounded: false, fear: 0, runDir: 1 as const, runT: 0 };

export interface MatchConfig {
  level: LevelDef;
  players: { char: CharId; bot: boolean }[];
  seed: number;
  seconds?: number;
  /** Restrict the glitch pool (custom matches and tests). */
  glitchPool?: string[];
  /** Highest stack size; defaults to 3. */
  maxStack?: number;
  /** Seconds of "get ready" before control is given. */
  countdown?: number;
}
export interface ActiveGlitch { def: GlitchDef; age: number; }

export class World {
  readonly rng: Rng;
  readonly level: LevelDef;
  readonly pool: GlitchDef[];
  readonly length: number;
  readonly maxStack: number;
  players: Player[] = [];
  solids: Solid[] = [];
  cores: Core[] = [];
  crates: Crate[] = [];
  pins: Pin[] = [];
  echoes: Echo[] = [];
  /** The street pigeon of this place. */
  critters: Critter[] = [];

  // --- glitch state for the renderer. Timers are Infinity while their glitch is off. ---
  /** Bodies swapped: seconds until the next swap. The tell starts at 1.5. */
  bodySwapIn = Infinity;
  /** Bodies swapped: whose place each player will take, by player index; -1 for nobody. */
  bodySwapTo: number[] = [];
  /** Rewind loop: seconds until the snap. Ghosts appear at 2. */
  rewindIn = Infinity;
  /** Rewind loop: body centre each player will snap back to, by player index. */
  rewindTo: (Vec | null)[] = [];
  /** Save Point lost: seconds until it hops. */
  saveHopIn = Infinity;
  /** Save Point lost: feet position it will hop to, known 2 s ahead. */
  saveNext: Vec | null = null;
  /** Time uneven: stripes that cover the whole stage; empty when time is even. */
  timeBands: TimeBand[] = [];
  /** World tilted: -1 downhill to the left .. 1 downhill to the right, eased; 0 when level. */
  tilt = 0;
  /** World tilted: seconds until it tips the other way. */
  tiltFlipIn = Infinity;
  /** Rivals magnetic: 1 pulls together, -1 pushes apart, 0 off. */
  magnetPole: -1 | 0 | 1 = 0;
  /** Rivals magnetic: seconds until the pole flips. */
  magnetFlipIn = Infinity;
  /** Map not loaded: seconds until the next platform is picked. */
  missTimer = 0;
  /** Copy error: one mirrored double per living rival; hidden while its place or its owner is pinned. */
  doubles: Double[] = [];
  save: SavePoint;
  /** Oldest first. */
  active: ActiveGlitch[] = [];
  /** The glitch being announced, and seconds until it lands. */
  warning: GlitchDef | null = null;
  warnT = 0;
  countdown: number;
  /** Match time elapsed, and time left. */
  time = 0;
  left: number;
  tick = 0;
  crashed = false;
  crash: CrashState | null = null;
  over = false;
  nextGlitch = GLITCH_EVERY;
  coreTimer = 0;
  events: SimEvent[] = [];
  private bag: GlitchDef[] = [];
  private nextId = 1;

  constructor(readonly cfg: MatchConfig) {
    this.rng = new Rng(cfg.seed);
    this.level = cfg.level;
    this.length = cfg.seconds ?? MATCH_SECONDS;
    this.left = this.length;
    this.maxStack = cfg.maxStack ?? 3;
    this.countdown = cfg.countdown ?? 3;
    this.pool = cfg.glitchPool ? cfg.glitchPool.map(glitchById) : [...GLITCHES];
    for (const s of cfg.level.solids) this.addSolid(s);
    this.save = { x: cfg.level.save.x, y: cfg.level.save.y, solidId: -1, flash: 0 };
    this.anchorSave();
    cfg.players.forEach((pc, i) => this.players.push(this.makePlayer(i, pc.char ?? CHAR_IDS[i], pc.bot)));
    for (const c of cfg.level.crates) {
      this.crates.push({ id: this.id(), x: c.x, y: c.y, w: c.s, h: c.s, s: c.s, vx: 0, vy: 0, scale: 1, angle: 0, grounded: false, groundId: -1, thrownBy: -1 });
    }
    this.critters.push(makePigeon(this));
    for (let i = 0; i < 3; i++) this.spawnCore();
    this.events.push({ type: 'start' });
  }

  id(): number { return this.nextId++; }
  fx(id: FxId, x: number, y: number, p?: number): void { this.events.push({ type: 'glitchfx', id, x, y, p }); }

  addSolid(d: Omit<Solid, 'id' | 'vx' | 'vy' | 'hx' | 'hy' | 'island' | 'fallIn' | 'gone' | 'missIn' | 'missing'>): Solid {
    const s: Solid = { ...d, id: this.id(), vx: 0, vy: 0, hx: d.x, hy: d.y, island: false, fallIn: Infinity, gone: false, missIn: Infinity, missing: 0 };
    this.solids.push(s);
    return s;
  }

  /** Bind the Save Point to whatever it stands on, so it rides islands. */
  anchorSave(): void {
    const s = this.solids.find((q) => !q.gone && q.kind !== 'liquid' && this.save.x >= q.x && this.save.x <= q.x + q.w && Math.abs(q.y - this.save.y) < 3);
    this.save.solidId = s ? s.id : -1;
  }

  private makePlayer(id: number, char: CharId, bot: boolean): Player {
    const sp = this.level.spawns[id % this.level.spawns.length];
    return {
      id, char, bot, x: sp.x, y: sp.y - BODY_H / 2, w: BODY_W, h: BODY_H, vx: 0, vy: 0,
      facing: sp.x < WORLD_W / 2 ? 1 : -1, gdir: 1, grounded: false, groundId: -1, offCeiling: false, wall: 0, wet: false,
      coyote: 0, jumpBuf: 0, jumpHeld: false, airJumps: 0, floatLeft: 0, carrying: 0,
      actT: 0, actCd: 0, actX: 1, actY: 0, actHit: 0, pinCd: 0, stun: 0, invuln: 0, dead: 0,
      scale: 1, scaleTo: 1, banked: 0, bankT: 0, lastHitBy: -1, downT: 0, tagCd: 0, prev: noInput(), input: noInput(),
      stats: { grabs: 0, hits: 0, falls: 0, pins: 0, steals: 0 },
    };
  }

  // ---- reality queries -------------------------------------------------
  inPin(x: number, y: number): boolean {
    for (const p of this.pins) if ((p.x - x) ** 2 + (p.y - y) ** 2 < p.r * p.r) return true;
    return false;
  }
  isActive(id: string): boolean {
    for (const a of this.active) if (a.def.id === id) return true;
    return false;
  }
  /** Is this glitch in force at this spot? Pins switch glitches off locally. */
  glitchAt(id: string, x: number, y: number): boolean { return this.isActive(id) && !this.inPin(x, y); }

  /** What a solid is to a body at x,y right now: 'solid', 'oneway', 'liquid' or null (not there). */
  kindFor(s: Solid, x: number, y: number): Solid['kind'] | null {
    if (s.gone || (s.missing > 0 && this.glitchAt('missing', x, y))) return null;
    if ((s.mat === 'stone' || s.mat === 'water') && this.glitchAt('swap', x, y)) return s.mat === 'stone' ? 'liquid' : 'solid';
    return s.kind;
  }

  // ---- glitch control --------------------------------------------------
  /** One glitch at first, two after 1:40, three after 3:00 (scaled for short matches). */
  stackLimit(): number {
    const f = this.time / this.length;
    return Math.min(this.maxStack, f < 1 / 3 ? 1 : f < 0.6 ? 2 : 3);
  }
  drawGlitch(): GlitchDef | null {
    const usable = (g: GlitchDef) => !this.isActive(g.id);
    if (!this.bag.some(usable)) this.bag = this.rng.shuffle([...this.pool]);
    const i = this.bag.findIndex(usable);
    return i < 0 ? null : this.bag.splice(i, 1)[0];
  }
  startGlitch(def: GlitchDef): void {
    if (this.isActive(def.id)) return;
    while (this.active.length >= Math.max(1, this.stackLimit())) this.endGlitch(this.active[0].def.id);
    this.active.push({ def, age: 0 });
    def.start?.(this);
    this.events.push({ type: 'glitch', id: def.id });
  }
  endGlitch(id: string): void {
    const i = this.active.findIndex((a) => a.def.id === id);
    if (i < 0) return;
    const [a] = this.active.splice(i, 1);
    a.def.end?.(this);
    this.events.push({ type: 'unglitch', id });
  }
  private stepGlitches(dt: number): void {
    if (this.pool.length) {
      this.nextGlitch -= dt;
      if (!this.warning && this.nextGlitch <= GLITCH_WARNING && this.left > GLITCH_WARNING + 2) {
        this.warning = this.drawGlitch();
        if (this.warning) this.events.push({ type: 'warn', id: this.warning.id });
      }
      this.warnT = Math.max(0, this.nextGlitch);
      if (this.nextGlitch <= 0) {
        this.nextGlitch += GLITCH_EVERY;
        const g = this.warning;
        this.warning = null;
        if (g) this.startGlitch(g);
      }
    }
    for (const a of [...this.active]) { a.age += dt; a.def.step?.(this, dt); }
  }

  // ---- cores -----------------------------------------------------------
  spawnCore(): void {
    const spots = this.crash?.spots ?? this.level.coreSpawns;
    const free = spots.map((_, i) => i).filter((i) => {
      const s = spots[i];
      return !this.cores.some((c) => (this.crash ? Math.hypot(c.x - s.x, c.y - s.y) < 40 : c.spawn === i)) && !this.players.some((p) => p.dead <= 0 && Math.hypot(p.x - s.x, p.y - s.y) < 60);
    });
    if (!free.length) return;
    const i = this.rng.pick(free);
    const s = spots[i];
    this.cores.push({ id: this.id(), x: s.x, y: s.y, vx: 0, vy: 0, loose: false, age: 0, lock: 0, spawn: i, ...CALM });
    this.events.push({ type: 'corespawn', x: s.x, y: s.y });
  }
  /** Knock n cores out of a player's hands. */
  dropCores(p: Player, n = p.carrying): void {
    n = Math.min(n, p.carrying);
    for (let i = 0; i < n; i++) {
      this.cores.push({
        id: this.id(), x: p.x, y: p.y - p.gdir * p.h * 0.5, vx: this.rng.range(-110, 110), vy: -p.gdir * this.rng.range(140, 230),
        loose: true, age: 0, lock: 0.45, spawn: -1, ...CALM,
      });
    }
    p.carrying -= n;
  }

  // ---- pins ------------------------------------------------------------
  dropPin(p: Player): void {
    this.pins.push({ x: p.x, y: p.y + (p.gdir * p.h) / 2 - p.gdir * 12, r: 0, t: PIN_SECONDS, owner: p.id });
    p.stats.pins++;
    this.events.push({ type: 'pin', x: p.x, y: p.y, p: p.id });
  }

  leader(): Player | null {
    const s = [...this.players].sort((a, b) => b.banked - a.banked);
    return s.length > 1 && s[0].banked > s[1].banked ? s[0] : null;
  }
  /** Final ranking. Ties share a rank. */
  ranking(): { player: Player; rank: number }[] {
    const s = [...this.players].sort((a, b) => b.banked - a.banked || a.id - b.id);
    return s.map((player) => ({ player, rank: s.filter((q) => q.banked > player.banked).length + 1 }));
  }

  // ---- main step -------------------------------------------------------
  step(inputs: Input[]): void {
    if (this.over) return;
    const dt = TICK;
    this.tick++;
    if (this.countdown > 0) {
      const n = Math.ceil(this.countdown);
      this.countdown -= dt;
      const m = Math.ceil(this.countdown);
      if (m !== n) this.events.push({ type: 'count', n: Math.max(0, m) });
      for (const p of this.players) stepPlayer(this, p, noInput(), dt);
      stepCrates(this, dt);
      stepCritters(this, dt);
      return;
    }
    this.time += dt;
    this.left = Math.max(0, this.length - this.time);
    this.stepGlitches(dt);
    if (!this.crashed && this.left <= CRASH_SECONDS && this.length > CRASH_SECONDS) {
      this.crashed = true;
      startCrash(this);
      this.events.push({ type: 'crash' });
    }
    if (this.crashed) stepCrash(this, dt);
    this.moveSolids(dt);
    for (const p of this.pins) {
      p.t -= dt;
      p.r = p.t > 0.25 ? Math.min(66, p.r + dt * 330) : Math.max(0, p.r - dt * 330);
      if (p.t <= 0) this.events.push({ type: 'pinend', x: p.x, y: p.y });
    }
    this.pins = this.pins.filter((p) => p.t > 0);
    for (const e of this.echoes) e.t -= dt;
    this.echoes = this.echoes.filter((e) => e.t > 0);
    stepCrates(this, dt);
    stepCritters(this, dt);
    this.players.forEach((p, i) => stepPlayer(this, p, inputs[i] ?? noInput(), dt * (p.dead > 0 ? 1 : rateAt(this, p.x, p.y))));
    stepContacts(this, dt);
    stepCores(this, dt);
    this.save.flash = Math.max(0, this.save.flash - dt);
    if (this.cores.length + this.players.reduce((n, p) => n + p.carrying, 0) < CORES_ABOUT) {
      this.coreTimer += dt;
      if (this.coreTimer > (this.crashed ? CORE_EVERY_CRASH : CORE_EVERY)) { this.coreTimer = 0; this.spawnCore(); }
    }
    const secs = Math.ceil(this.left);
    if (secs <= 10 && secs > 0 && Math.ceil(this.left + dt) !== secs) this.events.push({ type: 'count', n: secs });
    if (this.left <= 0) { this.over = true; this.events.push({ type: 'over' }); }
  }

  /** Advance moving solids and carry whatever rides them. */
  private moveSolids(dt: number): void {
    for (const s of this.solids) {
      if (s.gone || (!s.vx && !s.vy)) continue;
      const dx = s.vx * dt, dy = s.vy * dt;
      s.x += dx; s.y += dy;
      for (const p of this.players) if (p.groundId === s.id && p.grounded) carry(this, p, dx, dy);
      for (const c of this.critters) if (c.groundId === s.id && c.grounded) { c.x += dx; c.y += dy; }
      for (const c of this.crates) if (c.grounded && overlapsX(c, s) && Math.abs(c.y + c.h / 2 - s.y) < 3) { c.x += dx; c.y += dy; }
      if (this.save.solidId === s.id) { this.save.x += dx; this.save.y += dy; }
      if (s.y > WORLD_H + 120) s.gone = true;
    }
  }

  /** Take the events since the last call (rendering and audio feed on these). */
  drain(): SimEvent[] { const e = this.events; this.events = []; return e; }
  kill(p: Player): void { killPlayer(this, p); }
}
const overlapsX = (b: Body, s: Solid) => b.x + b.w / 2 > s.x && b.x - b.w / 2 < s.x + s.w;
