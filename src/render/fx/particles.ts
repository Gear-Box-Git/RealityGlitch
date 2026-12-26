import type { Color, Pix } from '../pix.ts';

export interface Bit {
  x: number; y: number; vx: number; vy: number;
  /** Pixels across at birth; bits shrink in whole steps, never fade. */
  s: number;
  c: Color;
  life: number; ttl: number;
  g: number; drag: number;
  /** >0 draws a line this long along the velocity instead of a square. */
  len: number;
}
const MAX = 500;

/** Flat pixels thrown about by the action. */
export class Particles {
  readonly bits: Bit[] = [];
  add(b: Partial<Bit> & { x: number; y: number; c: Color }): void {
    if (this.bits.length >= MAX) this.bits.shift();
    const ttl = b.ttl ?? 0.4;
    this.bits.push({ vx: 0, vy: 0, s: 2, g: 0, drag: 0, len: 0, ...b, ttl, life: ttl });
  }
  update(dt: number): void {
    let n = 0;
    for (const b of this.bits) {
      b.life -= dt;
      if (b.life <= 0) continue;
      b.vy += b.g * dt;
      const k = Math.max(0, 1 - b.drag * dt);
      b.vx *= k; b.vy *= k; b.x += b.vx * dt; b.y += b.vy * dt;
      this.bits[n++] = b;
    }
    this.bits.length = n;
  }
  draw(p: Pix): void {
    for (const b of this.bits) {
      const k = b.life / b.ttl;
      if (b.len) {
        const l = Math.hypot(b.vx, b.vy) || 1, n = b.len * k;
        p.line(b.x, b.y, b.x - (b.vx / l) * n, b.y - (b.vy / l) * n, b.c);
        if (b.s > 1) p.line(b.x, b.y + 1, b.x - (b.vx / l) * n * 0.6, b.y + 1 - (b.vy / l) * n * 0.6, b.c);
      } else { const s = Math.max(1, Math.ceil(b.s * Math.min(1, k * 1.4))); p.rect(b.x - s / 2, b.y - s / 2, s, s, b.c); }
    }
  }
}
