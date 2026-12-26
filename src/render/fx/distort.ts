import { Rng } from '../../sim/rng.ts';
import type { World } from '../../sim/world.ts';
import { GLITCH_WARNING } from '../../sim/types.ts';
import { GLITCH, GLITCH_LIGHT } from '../palette.ts';
import type { Color, Pix } from '../pix.ts';

/** The one magenta used for scan bars in the artifact. */
const BAR: Color = 0xf030b8;
interface Band { y: number; h: number; amp: number; seed: number; life: number; }
interface Bar { x: number; y: number; w: number; h: number; life: number; }
interface Square { x: number; y: number; vx: number; vy: number; s: number; a: number; va: number; c: Color; rank: number; front: boolean; }

/** Full-width damage to the picture: torn rows, scan bars and drifting squares. */
export class Distort {
  private bands: Band[] = [];
  private bars: Bar[] = [];
  private squares: Square[] = [];
  private rng = new Rng(77);
  private row: Uint32Array;
  private burst = 0;
  private sweep = 0;
  private t = 0;
  /** 0..1: how hard the picture is tearing right now. */
  level = 0;
  private density = 0;
  constructor(private w: number, private h: number) {
    this.row = new Uint32Array(w);
    const r = this.rng;
    for (let i = 0; i < 64; i++) {
      const big = r.next(), s = big > 0.55 ? r.range(7, 12) : r.range(3, 6);
      this.squares.push({
        x: r.range(0, w), y: r.range(0, h), vx: r.range(-5, 5), vy: -r.range(5, 20), s, a: r.range(0, 1.5), va: r.range(-0.7, 0.7),
        c: [0xff50c0, 0x6c2078, 0x280a44, 0xff50c0, 0x511b65][i % 5], rank: i / 64, front: s < 6 && i % 3 === 0,
      });
    }
  }
  /** Something just changed: tear hard, then settle. */
  hit(amount: number): void { this.burst = Math.max(this.burst, amount); this.sweep = Math.max(this.sweep, amount); this.owed = Math.round(amount * 5); }
  /** Bands due at once, so a change is seen on its very first frame. */
  private owed = 0;

  update(dt: number, w: World, unreal: number, calm: boolean): void {
    this.t += dt;
    this.burst = Math.max(0, this.burst - dt / 0.75);
    this.sweep = Math.max(0, this.sweep - dt / 1.4);
    const n = w.active.length, warn = w.warning ? Math.max(0, 1 - w.warnT / GLITCH_WARNING) : 0;
    const hold = (n ? 0.03 + n * 0.02 : 0) + (w.crashed && !w.over ? 0.03 : 0);
    this.level = calm ? 0 : Math.min(1, this.burst + hold + (w.warning ? 0.02 + warn * warn * 0.4 : 0));
    this.density += (Math.min(1, unreal * 1.05) - this.density) * (1 - Math.exp(-dt * 2.5));
    const r = this.rng, L = this.level;
    for (const b of this.bands) b.life -= dt;
    for (const b of this.bars) b.life -= dt;
    this.bands = this.bands.filter((b) => b.life > 0); this.bars = this.bars.filter((b) => b.life > 0);
    if (L > 0) {
      for (let n = this.owed + (r.next() < L * 100 * dt ? 1 : 0); n > 0 && this.bands.length < 10; n--) this.bands.push({ y: r.int(this.h), h: 2 + r.int(3 + L * 16), amp: 4 + r.range(4, 22) * Math.min(1, L * 1.6), seed: r.int(1e6), life: r.range(0.05, 0.16) });
      if (r.next() < (0.02 + L) * 85 * dt && this.bars.length < 20) this.bars.push({ x: r.range(-20, this.w - 20), y: r.int(this.h), w: r.range(20, 78), h: 1 + r.int(2), life: r.range(0.08, 0.2 + 0.25 * (1 - L)) });
    }
    this.owed = 0;
    if (this.density > 0.02) for (const s of this.squares) {
      const k = calm ? 0.35 : 1;
      s.x += s.vx * dt * k; s.y += s.vy * dt * k; s.a += s.va * dt * k;
      if (s.y < -10) { s.y = this.h + 10; s.x = r.range(0, this.w); }
      if (s.x < -10) s.x += this.w + 20; else if (s.x > this.w + 10) s.x -= this.w + 20;
    }
  }

  private torn(p: Pix, b: Band): void {
    const { w } = this, d = p.data;
    let h = b.seed | 1, off = 0, left = 0;
    const next = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296; };
    const cuts: number[] = [];
    for (let y = b.y; y < Math.min(this.h, b.y + b.h); y++) {
      if (left-- <= 0) {
        // Rows slip in small groups, and some stretches slip further, so the damage reads as ragged blocks.
        left = Math.floor(next() * 4); off = Math.round((next() * 2 - 1) * b.amp);
        cuts.length = 0;
        for (let x = 0; x < w;) { const e = Math.min(w, x + 10 + Math.floor(next() * 70)), q = next(); cuts.push(e, q < 0.22 ? off * 2 + 4 : q < 0.4 ? 0 : off); x = e; }
      }
      const o = y * w;
      this.row.set(d.subarray(o, o + w));
      for (let i = 0, x = 0; i < cuts.length; i += 2) {
        const e = cuts[i], from = Math.max(0, Math.min(w - (e - x), x - cuts[i + 1]));
        d.set(this.row.subarray(from, from + e - x), o + x);
        x = e;
      }
    }
  }
  private drawSquares(p: Pix, front: boolean): void {
    for (const s of this.squares) {
      if (s.front !== front || s.rank > this.density) continue;
      const c = Math.cos(s.a) * s.s * 0.62, n = Math.sin(s.a) * s.s * 0.62;
      p.poly([[s.x + c, s.y + n], [s.x - n, s.y + c], [s.x - c, s.y - n], [s.x + n, s.y - c]], s.c);
    }
  }
  /** Squares far behind the action, over the graded backdrop. */
  under(p: Pix): void { if (this.density > 0.02) this.drawSquares(p, false); }
  /** Everything that damages the finished picture. */
  over(p: Pix, w: World, calm: boolean): void {
    if (this.density > 0.02) this.drawSquares(p, true);
    if (calm) {
      // Steady stand-ins: one slow line that reaches the floor as the glitch lands, one that leaves after it.
      if (w.warning) { const y = (1 - w.warnT / GLITCH_WARNING) * (this.h - 3); p.rect(0, y, this.w, 1, GLITCH); }
      if (this.sweep > 0) { const y = this.sweep * (this.h - 3), k = Math.min(1, this.sweep * 2) * this.w; p.rect((this.w - k) / 2, y, k, 1, GLITCH_LIGHT); }
      return;
    }
    for (const b of this.bands) this.torn(p, b);
    for (const b of this.bars) p.rect(b.x, b.y, b.w, b.h, BAR);
  }
}
