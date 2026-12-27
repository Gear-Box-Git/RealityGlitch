import type { Player, SimEvent } from '../../sim/types.ts';
import type { World } from '../../sim/world.ts';
import { Rng } from '../../sim/rng.ts';
import { CREAM, PLAYER } from '../palette.ts';
import { Pix, mix, type Color } from '../pix.ts';
import { text } from '../font.ts';
import { Particles } from './particles.ts';
import { ghost } from './echo.ts';
import { dustColour } from './props.ts';

type Shape =
  | { k: 'star'; x: number; y: number; age: number; ttl: number; r: number; a: number }
  | { k: 'ring'; x: number; y: number; age: number; ttl: number; r: number; c: Color }
  | { k: 'beam'; x: number; y: number; age: number; ttl: number; c: Color }
  | { k: 'ripple'; x: number; y: number; age: number; ttl: number }
  | { k: 'plus'; x: number; y: number; age: number; ttl: number; c: Color }
  | { k: 'ghost'; x: number; y: number; age: number; ttl: number; pix: Pix; drift: number };

/** What the renderer remembers about one player between frames. */
export interface Anim {
  stride: number; spin: number;
  /** Seconds left of a frozen hit, where it is frozen, and the catch-up afterwards. */
  hold: number; hx: number; hy: number; dx: number; dy: number;
  px: number; py: number; foot: number; trail: number;
}
export const newAnim = (p: Player): Anim => ({ stride: 0, spin: 0, hold: 0, hx: 0, hy: 0, dx: 0, dy: 0, px: p.x, py: p.y, foot: 0, trail: 0 });
/** Where a player is drawn, which lags the truth for a moment after a hard hit. */
export const drawnAt = (p: Player, a: Anim): { x: number; y: number } => (a.hold > 0 ? { x: a.hx, y: a.hy } : { x: p.x + a.dx, y: p.y + a.dy });

const WATER = 0xcff2ee, SPARK = 0xffe08a, BITS = 0xadffff;

/** Turns sim events and movement into particles and short-lived flat shapes. */
export class Feedback {
  readonly bits = new Particles();
  private shapes: Shape[] = [];
  private rng = new Rng(5);
  private dust: Color;
  constructor(private w: World, rim: Color, private anims: Anim[], private snap: (i: number, x: number, y: number) => Pix) { this.dust = dustColour(rim); }

  private r(a: number, b: number): number { return this.rng.range(a, b); }
  /** A fan of bits. `dir` is the middle of the fan in radians. */
  private spray(n: number, x: number, y: number, dir: number, spread: number, v: number, c: Color | Color[], o: { s?: number; g?: number; ttl?: number; drag?: number } = {}): void {
    for (let i = 0; i < n; i++) {
      const a = dir + this.r(-spread, spread), k = v * this.r(0.4, 1);
      this.bits.add({ x, y, vx: Math.cos(a) * k, vy: Math.sin(a) * k, c: Array.isArray(c) ? c[i % c.length] : c, s: this.r(1, (o.s ?? 2) + 0.99) | 0, g: o.g ?? 0, drag: o.drag ?? 2, ttl: (o.ttl ?? 0.4) * this.r(0.6, 1.1) });
    }
  }
  private hold(i: number, s: number): void {
    const a = this.anims[i], q = this.w.players[i];
    if (!a || a.hold > 0 || q.dead > 0) return;
    a.hx = a.px; a.hy = a.py; a.hold = s;
  }

  /** Moments inside glitches, from the rules' `glitchfx` events. Magenta is right here, unless reality holds:
   *  a crate can squeeze somebody out, or a core fall off the world, with no glitch about. */
  private moment(id: string, x: number, y: number, who: number | undefined): void {
    const M = this.w.active.length || this.w.crashed || id === 'savehop' ? [0xf23bb4, 0xff7ad6, 0xffffff] : [this.dust, CREAM, 0xffffff], UP = -Math.PI / 2;
    const ring = (r: number, ttl = 0.3) => this.shapes.push({ k: 'ring', x, y, age: 0, ttl, r, c: M[1] });
    switch (id) {
      case 'swapbody': case 'rewind': {
        const q = who === undefined ? undefined : this.w.players[who];
        if (q) this.shapes.push({ k: 'ghost', x, y, age: 0, ttl: 0.4, pix: ghost(this.snap(q.id, x, y), 'striped'), drift: 0 });
        this.spray(12, x, y, UP, Math.PI, 110, M, { drag: 4 });
        if (q) this.shapes.push({ k: 'ring', x: q.x, y: q.y, age: 0, ttl: 0.3, r: 34, c: M[1] });
        break;
      }
      case 'impact': ring(60, 0.35); this.spray(14, x, y, UP, 1.4, 170, [this.dust, M[0]], { g: 380, s: 3 }); break;
      case 'bounce': this.spray(5, x, y, UP, 1.2, 90, M, { drag: 3 }); break;
      case 'savehop': this.spray(24, x, y - 18, UP, Math.PI, 150, M, { drag: 3, s: 3, ttl: 0.6 }); ring(44, 0.4); break;
      case 'missing': case 'loaded': for (let i = -3; i <= 3; i++) this.spray(3, x + i * 12, y, UP, Math.PI, 60, M, { g: id === 'missing' ? 260 : -120, ttl: 0.5 }); break;
      case 'stomp': case 'boop': this.shapes.push({ k: 'star', x, y, age: 0, ttl: 0.14, r: id === 'boop' ? 22 : 14, a: this.r(0, 1) }); this.spray(10, x, y, UP, 1.5, 150, [CREAM, M[1]], { drag: 3 }); break;
      case 'wrap': case 'pop': case 'tag': case 'giant': case 'eject': case 'corelost': case 'scare': ring(id === 'giant' ? 50 : 18, 0.25); this.spray(8, x, y, UP, Math.PI, 90, M, { drag: 4 }); break;
      default:
    }
  }

  private on(e: SimEvent, calm: boolean): void {
    const g = e as unknown as { type: string; id: string; x: number; y: number; p?: number };
    if (g.type === 'glitchfx') { this.moment(g.id, g.x, g.y, g.p); return; }
    const w = this.w, UP = -Math.PI / 2;
    switch (e.type) {
      case 'jump': case 'airjump': case 'walljump': {
        const q = w.players[e.p], g = q.gdir, c = e.type === 'airjump' ? 0x7ff0f4 : this.dust;
        if (e.type === 'walljump') this.spray(7, q.x - q.facing * q.w * 0.5, q.y, q.facing > 0 ? 0 : Math.PI, 1.2, 60, c, { drag: 4 });
        else for (const s of [-1, 1]) this.spray(4, e.x + s * 4, e.y - g, s > 0 ? g * 0.25 : Math.PI - g * 0.25, 0.35, 75 * q.scale, c, { drag: 5, s: 2 });
        break;
      }
      case 'land': {
        const q = w.players[e.p], hard = Math.min(1, ((e.n ?? 200) - 120) / 380) * (q.char === 'brick' ? 1.4 : 1), n = 3 + Math.round(hard * 7);
        for (const s of [-1, 1]) this.spray(n, e.x + s * 4 * q.scale, e.y - q.gdir * 1.5, s > 0 ? -0.18 * q.gdir : Math.PI + 0.18 * q.gdir, 0.2, (60 + 110 * hard) * q.scale, this.dust, { drag: 5, s: hard > 0.5 ? 3 : 2, ttl: 0.45 });
        break;
      }
      case 'grab':
        this.spray(12, e.x, e.y, UP, Math.PI, 95, [SPARK, 0xffffff, 0xffbf40], { drag: 4, ttl: 0.45 });
        this.shapes.push({ k: 'ring', x: e.x, y: e.y, age: 0, ttl: 0.22, r: 18, c: 0xfff3b0 });
        break;
      case 'corespawn':
        this.shapes.push({ k: 'ring', x: e.x, y: e.y, age: 0, ttl: 0.4, r: 22, c: 0xffd76a });
        this.spray(8, e.x, e.y, UP, Math.PI, 50, SPARK, { drag: 2, ttl: 0.6 });
        break;
      case 'bank':
        for (let i = 0; i < 16; i++) this.bits.add({ x: e.x + this.r(-13, 13), y: e.y + this.r(-6, 16), vy: -this.r(30, 95), vx: this.r(-8, 8), c: i % 4 ? BITS : 0xffffff, s: 1 + (i % 3), ttl: this.r(0.5, 1), drag: 0.6 });
        this.spray(8, e.x, e.y, UP, 1.1, 120, [SPARK, 0xffffff], { g: 220, ttl: 0.6, drag: 1 });
        this.shapes.push({ k: 'plus', x: e.x, y: e.y - 18, age: 0, ttl: 0.9, c: mix(PLAYER[w.players[e.p].char], 0xffffff, 0.45) });
        break;
      case 'act': {
        const q = w.players[e.p], a = this.anims[e.p];
        if (q.char === 'null') {
          const from = this.snap(e.p, a.px, a.py);
          this.shapes.push({ k: 'ghost', x: a.px, y: a.py, age: 0, ttl: 0.42, pix: from, drift: -14 });
          const d = Math.hypot(q.x - a.px, q.y - a.py), n = Math.round(d / 7);
          for (let i = 0; i < n; i++) this.bits.add({ x: a.px + ((q.x - a.px) * i) / n, y: a.py + ((q.y - a.py) * i) / n + this.r(-16, 16), vx: q.actX * 60, vy: q.actY * 60, len: this.r(4, 12), s: 1, c: i % 3 ? 0x8a9cf0 : 0x8ff0e4, ttl: 0.15 + (0.25 * i) / n });
          for (let i = 0; i < 14; i++) { const an = this.r(0, 6.28), m = this.r(14, 26); this.bits.add({ x: q.x + Math.cos(an) * m, y: q.y + Math.sin(an) * m * 1.3, vx: -Math.cos(an) * m * 4, vy: -Math.sin(an) * m * 5, c: i % 3 ? 0x8a9cf0 : 0x8ff0e4, ttl: 0.22, s: 2 }); }
        } else if (q.char === 'vex') {
          this.shapes.push({ k: 'ghost', x: a.px, y: a.py, age: 0, ttl: 0.26, pix: this.snap(e.p, a.px, a.py), drift: 0 });
        } else if (q.char === 'zip') this.spray(16, q.x, q.y + (q.gdir * q.h) / 2, (Math.PI / 2) * q.gdir, 0.5, 190, [0x7ff0f4, 0xffffff, 0xffb84a], { drag: 4, s: 3, ttl: 0.4 });
        break;
      }
      case 'hit': {
        const q = w.players[e.p], by = w.players[q.lastHitBy], heavy = by?.char === 'brick' && by.actT > 0;
        const dir = Math.atan2(q.vy, q.vx || 0.01), x = by && Math.abs(by.x - q.x) < 70 ? q.x - Math.sign(q.x - by.x) * q.w * 0.4 : q.x;
        this.shapes.push({ k: 'star', x, y: q.y - q.gdir * 6 * q.scale, age: 0, ttl: heavy ? 0.16 : 0.12, r: (heavy ? 20 : 12) * Math.sqrt(q.scale), a: this.r(0, 1) });
        this.spray(heavy ? 16 : 9, x, q.y - q.gdir * 6, dir, 0.7, heavy ? 260 : 150, [CREAM, 0xffffff, SPARK], { drag: 4, s: 3, ttl: 0.4 });
        if (!calm) { this.hold(e.p, heavy ? 0.09 : 0.05); if (heavy) this.hold(by.id, 0.09); }
        break;
      }
      case 'fall': {
        const q = w.players[e.p];
        this.spray(18, e.x, Math.min(312, Math.max(4, e.y)), e.y > 158 ? UP : -UP, 0.5, 260, [PLAYER[q.char], CREAM], { g: e.y > 158 ? 300 : -300, drag: 1, s: 3, ttl: 0.7 });
        break;
      }
      case 'respawn':
        this.shapes.push({ k: 'beam', x: e.x, y: e.y, age: 0, ttl: 0.55, c: PLAYER[w.players[e.p].char] });
        for (let i = 0; i < 14; i++) this.bits.add({ x: e.x + this.r(-10, 10), y: e.y + this.r(-20, 24), vy: -this.r(30, 110), c: i % 2 ? 0xffffff : PLAYER[w.players[e.p].char], s: 2, ttl: this.r(0.3, 0.8) });
        break;
      case 'splash': {
        const q = w.players[e.p], k = Math.sqrt(q.scale);
        for (const s of [-1, 1]) this.spray(8, e.x + s * 5 * k, e.y, UP + s * 0.45, 0.3, 170 * k, [WATER, 0xffffff, 0x8fd4d6], { g: 520, drag: 0.5, s: 3, ttl: 0.6 });
        this.shapes.push({ k: 'ripple', x: e.x, y: e.y, age: 0, ttl: 0.9 });
        break;
      }
      case 'islandfall': {
        const s = w.solids.find((o) => o.island && Math.abs(o.x + o.w / 2 - e.x) < 8 && Math.abs(o.y - e.y) < 20), hw = (s?.w ?? 60) / 2;
        for (let i = 0; i < 26; i++) this.bits.add({ x: e.x + this.r(-hw, hw), y: e.y + this.r(0, 14), vx: this.r(-40, 40), vy: -this.r(-10, 90), g: 420, c: [this.dust, 0x2a2436, 0x14101e][i % 3], s: 1 + (i % 4), ttl: this.r(0.6, 1.2) });
        break;
      }
      case 'crate': this.spray(9, e.x, e.y, UP, Math.PI, 110, [0xdb935c, CREAM], { g: 200, s: 2 }); this.shapes.push({ k: 'star', x: e.x, y: e.y, age: 0, ttl: 0.12, r: 12, a: 0.3 }); break;
      case 'pinend': this.shapes.push({ k: 'ring', x: e.x, y: e.y, age: 0, ttl: 0.25, r: 16, c: 0xf4fff0 }); break;
      default:
    }
  }

  update(dt: number, events: SimEvent[], calm: boolean): void {
    const w = this.w;
    for (const e of events) this.on(e, calm);
    w.players.forEach((q, i) => {
      const a = this.anims[i];
      if (a.hold > 0) { a.hold -= dt; if (a.hold <= 0) { a.dx = a.hx - q.x; a.dy = a.hy - q.y; } } else { const k = Math.exp(-dt * 22); a.dx *= k; a.dy *= k; }
      if (q.dead > 0) { a.hold = a.dx = a.dy = 0; }
      if (Math.abs(q.x - a.px) > 60 || Math.abs(q.y - a.py) > 60) a.dx = a.dy = 0;
      a.px = q.x; a.py = q.y;
      if (q.dead > 0) return;
      const feet = q.y + (q.gdir * q.h) / 2, speed = Math.abs(q.vx), step = Math.floor(a.stride / Math.PI);
      if (step !== a.foot) {
        a.foot = step;
        if (q.wet) this.shapes.push({ k: 'ripple', x: q.x, y: q.y - q.h * 0.12, age: 0, ttl: 0.6 });
        else if (q.grounded && speed > 80 && q.char !== 'zip' && q.char !== 'null') this.spray(q.char === 'brick' ? 4 : 2, q.x - q.facing * 5, feet - q.gdir, (q.facing > 0 ? Math.PI + 0.5 * q.gdir : -0.5 * q.gdir), 0.4, 42, this.dust, { drag: 3, s: q.char === 'brick' ? 3 : 2, ttl: 0.35 });
      }
      if (q.grounded && speed > 60 && q.input.x * q.vx < 0) this.spray(1, q.x + Math.sign(q.vx) * 6, feet - q.gdir, UPWARD * q.gdir, 0.7, 55, this.dust, { ttl: 0.3 });
      if (q.char === 'vex' && q.actT > 0) for (let n = 0; n < 2; n++) this.bits.add({ x: q.x - q.actX * 8, y: q.y + this.r(-18, 16), vx: q.actX * 90, vy: q.actY * 90, len: this.r(12, 34), s: n + 1, c: [0x9ff6f6, 0xffffff, 0xe8503c][this.rng.int(3)], ttl: this.r(0.12, 0.24) });
      a.trail += dt * (q.carrying ? 7 + speed * 0.06 : 0);
      while (a.trail > 1) { a.trail--; const u = Math.sin(a.spin), v = -Math.cos(a.spin), d = q.h / 2 + 9; this.bits.add({ x: q.x + u * d + this.r(-5, 5), y: q.y + v * d + this.r(-5, 5), vx: -q.vx * 0.12, vy: this.r(6, 26), c: this.rng.int(3) ? SPARK : 0xffffff, s: 1 + this.rng.int(2), ttl: this.r(0.25, 0.6) }); }
    });
    for (const c of w.cores) if (this.rng.next() < dt * (c.loose ? 14 : 2)) this.bits.add({ x: c.x + this.r(-7, 7), y: c.y + this.r(-7, 7), vy: this.r(4, 18), c: SPARK, s: 1, ttl: 0.5 });
    // Rubble trickles from islands that are about to go.
    for (const s of w.solids) if (s.island && !s.gone && s.fallIn > 0 && s.fallIn < 3 && this.rng.next() < dt * 26) this.bits.add({ x: s.x + this.r(4, s.w - 4), y: s.y + Math.min(s.h, 40), vy: 20, g: 420, c: this.dust, s: 1 + this.rng.int(3), ttl: 0.7 });
    this.bits.update(dt);
    for (const s of this.shapes) s.age += dt;
    this.shapes = this.shapes.filter((s) => s.age < s.ttl);
  }

  /** Behind the figures. */
  under(p: Pix, near: Near): void {
    for (const s of this.shapes) {
      const k = s.age / s.ttl;
      if (!near(s.x, s.y, 60)) continue;
      if (s.k === 'ghost') dissolve(p, s.pix, s.x, s.y + s.drift * k, k);
      else if (s.k === 'beam') {
        const h = 11 * (1 - k * k);
        p.rect(s.x - h - 3, 0, h * 2 + 6, s.y + 24, s.c, 0.18); p.rect(s.x - h, 0, h * 2, s.y + 24, s.c, 0.35); p.rect(s.x - h * 0.4, 0, h * 0.8, s.y + 24, CREAM, 0.6);
        p.rect(s.x - 16 * (0.4 + k), s.y + 23, 32 * (0.4 + k), 2, mix(s.c, 0xffffff, 0.5));
      } else if (s.k === 'ripple') for (const d of [0, 0.35]) {
        const q = k - d; if (q < 0) continue;
        const e = 6 + q * 30, l = 7 * (1 - q); p.rect(s.x - e - l, s.y + d * 6, l, 1, WATER); p.rect(s.x + e, s.y + d * 6, l, 1, WATER);
      }
    }
  }
  /** In front of the figures. */
  over(p: Pix, near: Near): void {
    this.bits.draw(p);
    for (const s of this.shapes) {
      const k = s.age / s.ttl;
      if (!near(s.x, s.y, 40)) continue;
      if (s.k === 'ring') p.ring(s.x, s.y, s.r * (0.35 + 0.65 * k), k < 0.5 ? 2 : 1, s.c);
      else if (s.k === 'star') {
        const r = s.r * (k < 0.6 ? 0.85 + 0.35 * k : 1.3 * (1 - k) + 0.1), pts: [number, number][] = [], inner: [number, number][] = [];
        for (let i = 0; i < 16; i++) { const a = s.a + (i * Math.PI) / 8, m = i % 2 ? r * 0.38 : r * (i % 4 ? 0.72 : 1); pts.push([s.x + Math.cos(a) * m, s.y + Math.sin(a) * m]); inner.push([s.x + Math.cos(a) * m * 0.55, s.y + Math.sin(a) * m * 0.55]); }
        p.poly(pts, k < 0.6 ? 0xffd76a : 0xff9a4a); if (k < 0.75) p.poly(inner, 0xffffff);
      } else if (s.k === 'plus') text(p, '+1', s.x, s.y - 16 * (1 - (1 - k) ** 2), s.c, { align: 'c', scale: 2, shadow: 0x0a1c26 });
    }
  }
}
const UPWARD = -Math.PI / 2;
export type Near = (x: number, y: number, r: number) => boolean;

/** Lay a figure down with blocks missing: k 0 is whole, 1 is gone. */
export function dissolve(p: Pix, s: Pix, x: number, y: number, k: number): void {
  const x0 = Math.round(x - s.w / 2 - p.ox), y0 = Math.round(y - s.h / 2 - p.oy);
  for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
    const v = s.data[j * s.w + i];
    if (v >>> 24 < 128) continue;
    const h = Math.imul((i >> 1) * 374761393 + (j >> 1) * 668265263, 1274126177);
    if (((h ^ (h >>> 15)) & 255) / 255 < k * 1.1) continue;
    p.span(y0 + j, x0 + i, x0 + i + 1, ((v & 255) << 16) | (v & 0xff00) | (v >> 16 & 255));
  }
}
