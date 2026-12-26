import { WORLD_W, type Material, type Player, type SimEvent } from '../sim/types.ts';
import type { World } from '../sim/world.ts';
import { Music, type Mood } from './music.ts';
import { PLAIN, isSfx, recipe, type Hit, type SfxName } from './sfx.ts';
import { trackFor } from './tracks.ts';
import { Patch, impulse, type Ctx } from './voice.ts';

export interface Volumes { master: number; music: number; sfx: number; }
export type UiSound = 'move' | 'ok' | 'back' | 'start' | 'error';

const LOOKAHEAD = 0.22, TIMER_MS = 40, MAX_SFX = 22;
/** Seconds before landing at which the warning ticks: closer and closer. */
const WARN_TICKS = [2.95, 2.4, 1.9, 1.45, 1.1, 0.8, 0.55, 0.36, 0.2, 0.08];
const BODY: Record<string, number> = { vex: 1.12, brick: 0.68, zip: 1.3, null: 0.92 };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Sliders feel even when loudness follows the square. */
const taper = (v: number) => clamp(Number.isFinite(v) ? v : 1, 0, 1) ** 2;

interface Graph { ctx: Ctx; master: GainNode; musicVol: GainNode; musicOn: GainNode; sfxVol: GainNode; sfxOn: GainNode; fx: GainNode; hall: GainNode; music: Music; }
interface Live { patch: Patch; rank: number; }
/** A sound that lasts as long as its rival: Zip's hum, Null's static. */
interface Drone { patch: Patch; gain: GainNode; pan: StereoPannerNode; pitch: AudioParam[]; char: string; }
interface Walk { dist: number; x: number; }

/**
 * All sound in the game. Safe to build anywhere: the AudioContext appears on unlock(), and every
 * call before that, or on a machine without audio, does nothing but remember what was asked for.
 */
export class AudioEngine {
  /** Follows the reduce-flashing option: a glitch dips the music instead of tearing it. */
  reduce = false;
  private g: Graph | null = null;
  private vol: Volumes = { master: 1, music: 1, sfx: 1 };
  private track: string | null = null;
  private live: Live[] = [];
  private lastAt = new Map<string, number>();
  private paused = false;
  private hidden = false;
  private timer: ReturnType<typeof setInterval> | undefined;
  private sleep: ReturnType<typeof setTimeout> | undefined;
  private world: World | null = null;
  private drones = new Map<number, Drone>();
  private walks = new Map<number, Walk>();
  private simSteps = false;
  private warnAt = 0;

  /** Tests and offline rendering pass their own context. */
  constructor(private readonly given?: Ctx) { if (given) this.guard(() => this.build(given)); }

  /** Call from any key, click or pad press; calling again is harmless. */
  unlock(): void {
    this.guard(() => {
      if (!this.g) {
        const AC = globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        this.build(new AC({ latencyHint: 'interactive' }));
        this.timer = setInterval(() => this.guard(() => this.pump()), TIMER_MS);
        (this.timer as { unref?: () => void }).unref?.();
        if (typeof document !== 'undefined') {
          const look = () => { this.hidden = document.hidden; this.settle(); };
          document.addEventListener('visibilitychange', look); look();
        }
      }
      if (!this.paused && !this.hidden) this.wake();
    });
  }
  setVolumes(v: Partial<Volumes>): void {
    this.vol = { ...this.vol, ...v };
    this.guard(() => {
      const g = this.g;
      if (!g) return;
      const t = g.ctx.currentTime;
      g.master.gain.setTargetAtTime(taper(this.vol.master), t, 0.02);
      g.musicVol.gain.setTargetAtTime(taper(this.vol.music), t, 0.02);
      g.sfxVol.gain.setTargetAtTime(taper(this.vol.sfx), t, 0.02);
    });
  }
  /** A track or level id. Asking for what is already playing changes nothing, so it can be called every frame. */
  playMusic(track: string | null, fade = 1.2): void {
    if (track === this.track) return;
    this.track = track;
    this.guard(() => { if (this.g) this.g.music.play(track === null ? null : trackFor(track), this.g.ctx.currentTime, fade); });
  }
  handle(events: SimEvent[], world: World): void {
    if (!this.g) return;
    for (const e of events) this.guard(() => this.on(e, world));
  }
  /** Once per frame; null outside a match. */
  update(world: World | null, dt: number): void {
    this.guard(() => {
      if (!this.g) return;
      if (world !== this.world) { this.world = world; this.walks.clear(); this.warnAt = 0; this.dropDrones(); }
      const mood: Mood = {
        stack: world && !world.over ? world.active.length : 0, clear: !!world && world.pins.length > 0,
        urgent: !!world && world.crashed && !world.over, reduce: this.reduce,
      };
      this.g.music.setMood(mood, this.g.ctx.currentTime);
      if (world && dt > 0 && !this.paused) { this.warnings(world); for (const p of world.players) this.tread(world, p, dt); }
    });
  }
  ui(kind: UiSound): void {
    this.guard(() => {
      if (!this.g || this.hidden) return;
      // Menus still click while the game is paused: wake just long enough to be heard.
      if (this.paused) { this.wake(); this.settle(700); }
      this.play(`ui-${kind}`, 0, 1, PLAIN, this.g.sfxVol);
    });
  }
  /** Freeze everything but menu sounds. */
  suspend(): void { this.paused = true; this.guard(() => this.settle()); }
  resume(): void { this.paused = false; this.guard(() => this.settle()); }
  /** Live voices, for tests and tuning. */
  get voices(): number { return this.live.length + this.drones.size + (this.g?.music.voices ?? 0); }

  // ---- plumbing --------------------------------------------------------
  /** Sound must never take the game down with it. */
  private guard(fn: () => void): void { try { fn(); } catch { /* go without */ } }

  private build(ctx: Ctx): void {
    const gain = (v: number, to: AudioNode) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; };
    // sum > glue > ceiling > master volume. The ceiling is a curve, so nothing can pass -1 dBFS.
    const master = gain(taper(this.vol.master), ctx.destination);
    const ceiling = ctx.createWaveShaper(), glue = ctx.createDynamicsCompressor();
    const curve = new Float32Array(4097);
    for (let i = 0; i < curve.length; i++) {
      const x = ((i / 2048) - 1) * 4, a = Math.abs(x);
      curve[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.28 * Math.tanh((a - 0.6) / 0.28));
    }
    ceiling.curve = curve; ceiling.connect(master);
    glue.threshold.value = -16; glue.knee.value = 10; glue.ratio.value = 5; glue.attack.value = 0.004; glue.release.value = 0.18;
    glue.connect(gain(0.25 * 0.7, ceiling));
    const sum = gain(1, glue);
    // Music sits under the action.
    const musicVol = gain(taper(this.vol.music), gain(0.68, sum)), musicOn = gain(1, musicVol);
    const sfxVol = gain(taper(this.vol.sfx), gain(1.35, sum)), sfxOn = gain(1, sfxVol), fx = gain(1, sfxOn);
    const hall = gain(1, sum), room = ctx.createConvolver();
    hall.disconnect(); room.buffer = impulse(ctx, 1.3, 0.55); hall.connect(room).connect(sfxOn);
    this.g = { ctx, master, musicVol, musicOn, sfxVol, sfxOn, fx, hall, music: new Music(ctx, musicOn) };
    if (this.track !== null) this.g.music.play(trackFor(this.track), ctx.currentTime, 0.6);
  }
  /** Schedule music up to `until`. Runs on a timer live; offline renders call it directly. */
  pump(until?: number): void {
    const g = this.g;
    if (!g || this.paused || this.hidden) return;
    const now = g.ctx.currentTime;
    g.music.advance(now, until ?? now + LOOKAHEAD);
  }
  private wake(): void { const c = this.g?.ctx; if (c && 'resume' in c && c.state !== 'running' && !this.given) (c as AudioContext).resume().catch(() => {}); }
  /** Bring the context in line with paused/hidden, fading first so nothing clicks. */
  private settle(linger = 90): void {
    const g = this.g;
    if (!g) return;
    const quiet = this.paused || this.hidden, t = g.ctx.currentTime;
    clearTimeout(this.sleep);
    for (const n of [g.musicOn, g.sfxOn]) n.gain.setTargetAtTime(quiet ? 0 : 1, t, quiet ? 0.015 : 0.05);
    if (!quiet) this.wake();
    else if (!this.given) this.sleep = setTimeout(() => { if (this.paused || this.hidden) (g.ctx as AudioContext).suspend().catch(() => {}); }, linger);
  }
  private play(name: SfxName, x: number, level = 1, hit: Hit = PLAIN, dest?: AudioNode): void {
    const g = this.g!, r = recipe(name), t = g.ctx.currentTime;
    if (t - (this.lastAt.get(name) ?? -1) < r.gap) return;
    if (this.live.length >= MAX_SFX) {
      const low = this.live.reduce((a, b) => (b.rank < a.rank ? b : a));
      if (low.rank > r.rank) return;
      this.live.splice(this.live.indexOf(low), 1);
      low.patch.kill(t);
    }
    this.lastAt.set(name, t);
    const p = new Patch(g.ctx, dest ?? g.fx, t + 0.003, (q) => { const i = this.live.findIndex((l) => l.patch === q); if (i >= 0) this.live.splice(i, 1); });
    this.live.push({ patch: p, rank: r.rank });
    // Rewire: recipe > level > pan > bus, with a send to the hall.
    p.out.disconnect();
    const pan = p.pan(clamp(x, -0.75, 0.75), dest ?? g.fx), amp = p.gain(level, pan);
    p.out.connect(amp);
    if (!dest) amp.connect(p.gain(r.wet, g.hall));
    r.play(p, hit);
  }

  // ---- events ----------------------------------------------------------
  private on(e: SimEvent, w: World): void {
    const root = this.g!.music.root, any = e as { x?: number; p?: number; n?: number; id?: string };
    const x = Number.isFinite(any.x) ? (any.x! / WORLD_W - 0.5) * 1.5 : 0;
    const who: Player | undefined = any.p === undefined ? undefined : w.players[any.p];
    const body = (who ? BODY[who.char] ?? 1 : 1) / Math.sqrt(who?.scale || 1);
    const hit: Hit = { ...PLAIN, body, root, n: any.n ?? 0, id: any.id ?? '', reduce: this.reduce };
    switch (e.type) {
      case 'jump': case 'airjump': case 'walljump': this.play(e.type, x, 0.8, hit); break;
      case 'land': this.play('land', x, 1, { ...hit, force: clamp(((e.n ?? 200) - 120) / 360, 0, 1) }); break;
      case 'step': this.simSteps = true; if (who) this.foot(w, who, x, hit); break;
      case 'grab': case 'bank': case 'hit': case 'fall': case 'respawn': case 'pin': case 'pinend': case 'splash': case 'echo': case 'corespawn': case 'islandfall': this.play(e.type, x, 1, hit); break;
      case 'act': { const id = `act-${who?.char}`; if (isSfx(id)) this.play(id, x, 1, hit); break; }
      case 'crate': this.play('crate', x, 1, hit); break;
      case 'glitch': this.play('glitch', 0, 1, hit); this.g!.music.jolt((e.id.length + w.active.length) % 2 ? 'stop' : 'stutter', this.g!.ctx.currentTime); break;
      case 'unglitch': this.play('unglitch', 0, 0.8, hit); break;
      case 'crash': this.play('crash', 0, 1, hit); break;
      case 'over': this.play('over', 0, 1, hit); break;
      case 'start': if (w.countdown > 0) this.play('count', 0, 1, hit); break;
      case 'count': this.play(e.n <= 0 ? 'go' : w.time > 0 ? 'final' : 'count', 0, 1, hit); break;
      // Events from newer sims, matched by name; 'warn' is heard through update(), the rest stay silent.
      default: { const type: string = e.type, id = type === 'glitchfx' ? `fx-${any.id}` : type; if (type !== 'warn' && isSfx(id)) this.play(id, x, 1, hit); }
    }
  }
  private warnings(w: World): void {
    if (!w.warning) { this.warnAt = 0; return; }
    let due = false;
    while (this.warnAt < WARN_TICKS.length && w.warnT <= WARN_TICKS[this.warnAt]) { this.warnAt++; due = true; }
    if (due) this.play('warn', (this.warnAt % 2 ? -1 : 1) * 0.25, 1, { ...PLAIN, n: this.warnAt, force: this.warnAt / WARN_TICKS.length });
  }

  // ---- feet, hum and static --------------------------------------------
  private material(w: World, p: Player): Material {
    const s = w.solids.find((q) => q.id === p.groundId);
    if (s) return s.mat;
    return w.crates.some((c) => c.id === p.groundId) ? 'wood' : 'stone';
  }
  private foot(w: World, p: Player, x: number, hit: Hit): void {
    if (p.char === 'zip') return;
    const name: SfxName = p.char === 'null' ? 'step-static' : `step-${this.material(w, p)}`;
    // Heavy rivals are heard, light ones barely.
    this.play(name, x, (p.char === 'brick' ? 1.25 : p.char === 'vex' ? 0.6 : 0.8) * Math.min(1.4, Math.sqrt(p.scale || 1)), hit);
  }
  private tread(w: World, p: Player, dt: number): void {
    const x = (p.x / WORLD_W - 0.5) * 1.5, speed = Math.abs(p.vx), there = p.dead <= 0 && !w.over;
    if (p.char === 'zip' || p.char === 'null') {
      const floating = p.char === 'null' && !p.grounded && p.jumpHeld && Math.abs(p.vy) < 60;
      this.drone(p, x, !there ? 0 : p.char === 'zip' ? 0.013 + 0.037 * Math.min(1, speed / 200) : floating ? 0.06 : 0, p.char === 'zip' ? 0.9 + speed / 420 + (p.grounded ? 0 : 0.12) : 1 + Math.sin(w.time * 17) * 0.2);
    }
    if (this.simSteps) return;
    let k = this.walks.get(p.id);
    if (!k) this.walks.set(p.id, (k = { dist: 0, x: p.x }));
    const moved = Math.abs(p.x - k.x);
    k.x = p.x;
    if (!there || !p.grounded || p.actT > 0 || speed < 25 || moved > 400 * dt + 4) { k.dist = Math.min(k.dist, 20); return; }
    k.dist += moved;
    const stride = (24 + speed * 0.09) * Math.sqrt(p.scale || 1);
    if (k.dist >= stride) { k.dist = 0; this.foot(w, p, x, { ...PLAIN, body: ((BODY[p.char] ?? 1) / Math.sqrt(p.scale || 1)) * (0.95 + ((p.x * 7) % 10) / 100) }); }
  }
  private drone(p: Player, x: number, level: number, pitch: number): void {
    const g = this.g!, t = g.ctx.currentTime;
    let d = this.drones.get(p.id);
    if (!d) {
      if (!level) return;
      const patch = new Patch(g.ctx, g.fx, t), pan = patch.pan(x), gain = patch.gain(0, pan), params: AudioParam[] = [];
      if (p.char === 'zip') {
        const lp = patch.filter('lowpass', 520, 1.5, gain);
        for (const [type, f, v] of [['sawtooth', 92, 0.7], ['sawtooth', 93.1, 0.7], ['triangle', 184.4, 1]] as const) params.push(patch.osc(type, f, patch.gain(v, lp), Infinity).detune);
      } else { const n = patch.noise(patch.filter('bandpass', 1900, 1.8, gain), Infinity, 0, 0.8); params.push(n.detune); }
      this.drones.set(p.id, (d = { patch, gain, pan, pitch: params, char: p.char }));
    }
    d.gain.gain.setTargetAtTime(level, t, 0.06);
    d.pan.pan.setTargetAtTime(clamp(x, -0.75, 0.75), t, 0.05);
    for (const q of d.pitch) q.setTargetAtTime(1200 * Math.log2(Math.max(0.2, pitch)), t, 0.08);
  }
  private dropDrones(): void {
    const t = this.g!.ctx.currentTime;
    for (const d of this.drones.values()) d.patch.kill(t, 0.15);
    this.drones.clear();
  }
}
