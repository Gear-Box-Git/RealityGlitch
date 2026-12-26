import { WORLD_H, WORLD_W, type Solid } from '../../sim/types.ts';
import { Pix, type Color } from '../pix.ts';

/** Shared pieces for places: cached layers, and the two looks of the solid/liquid swap. */
export const MELT: Color = 0xdb7cc4;

/** A full-stage picture painted once, on first use. */
export function layer(paint: (p: Pix) => void): () => Pix {
  let made: Pix | null = null;
  return () => { if (!made) { made = new Pix(WORLD_W, WORLD_H); paint(made); } return made; };
}
/** Lay a cached layer down inside the current clip. */
export function lay(p: Pix, src: Pix): void {
  if (p.w !== src.w || p.h !== src.h || p.ox || p.oy) { p.blit(src, 0, 0); return; }
  for (let y = 0; y < p.h; y++) p.copyRow(src, y, 0, y);
}
/** Repeatable noise in 0..1 for scattering details. */
export const rnd = (n: number): number => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

export function bands(p: Pix, rows: readonly (readonly [number, Color])[]): void {
  rows.forEach(([y, c], i) => p.rect(0, y, WORLD_W, (rows[i + 1]?.[0] ?? WORLD_H) - y, c));
}
export const wave = (x: number, t: number, amp = 1): number => Math.round((Math.sin(x * 0.075 + t * 1.7) * 2.4 + Math.sin(x * 0.033 - t * 1.1) * 1.6) * amp);

/** Fill below a moving surface, with an edge line `thick` px deep. */
export function surface(p: Pix, x: number, y: number, w: number, h: number, t: number, body: Color, edge: Color | null, thick = 2, amp = 1): void {
  const x0 = Math.max(0, Math.round(x)), x1 = Math.min(WORLD_W, Math.round(x + w)), Y = Math.round(y);
  if (h > 5) p.rect(x0, Y + 5, x1 - x0, h - 5, body);
  let from = x0, at = wave(x0, t, amp);
  for (let i = x0 + 1; i <= x1; i++) {
    const v = i < x1 ? wave(i, t, amp) : NaN;
    if (v === at) continue;
    p.rect(from, Y + at, i - from, Math.min(h, 5) - at, body);
    if (edge !== null) p.rect(from, Y + at, i - from, thick, edge);
    from = i; at = v;
  }
}
/** Stone that has turned to liquid: pink-edged waves with slow streaks inside. */
export function molten(p: Pix, s: Solid, t: number, body: Color, streak: Color): void {
  surface(p, s.x, s.y + 1, s.w, s.h - 1, t, body, MELT);
  for (let j = 0, y = s.y + 11; y < Math.min(s.y + s.h - 2, WORLD_H); y += 8, j++) {
    for (let x = s.x + 4 + ((j * 13) % 22); x < s.x + s.w - 6; x += 24 + rnd(x + j) * 8) {
      const o = Math.round(Math.sin(t * 0.8 + x * 0.05 + j) * 3), a = Math.max(s.x + 1, x + o);
      p.rect(a, y, Math.min(15, s.x + s.w - 2 - a), 1, streak);
    }
  }
}
/** Water that has turned to stone: pale glassy ice with fixed cracks. */
export function frozen(p: Pix, s: Solid, top: Color, upper: Color, body: Color, crack: Color): void {
  p.rect(s.x, s.y, s.w, s.h, body); p.rect(s.x, s.y, s.w, Math.min(9, s.h), upper); p.rect(s.x, s.y, s.w, 2, top);
  for (let i = 0, x = s.x + 22; x < s.x + s.w - 10; i++, x += 34) {
    p.line(x, s.y + 2, x + 6, s.y + 8, 0xe8fff4);
    const u = x - 14 + (i % 3) * 5;
    if (u + 15 > s.x + s.w) continue;
    p.line(u, s.y + 12, u + 14, s.y + 18, crack); p.line(u + 14, s.y + 18, u + 9, s.y + 26, crack);
  }
}
/** A slab seen edge-on: dark body, one lit edge on top, a shaded underside. */
export function slab(p: Pix, s: Solid, body: Color, edge: Color, under: Color): void {
  p.rect(s.x, s.y, s.w, s.h, body); p.rect(s.x, s.y + s.h - 2, s.w, 2, under); p.rect(s.x, s.y, s.w, 2, edge);
}
/** Lattice girder between two heights: chords, posts and diagonals. */
export function truss(p: Pix, x: number, y: number, w: number, h: number, c: Color, pitch = h): void {
  p.rect(x, y, w, 2, c); p.rect(x, y + h - 2, w, 2, c);
  const n = Math.max(1, Math.round(w / pitch)), d = w / n;
  for (let i = 0; i < n; i++) { const a = x + i * d, b = a + d; p.rect(a, y, 2, h, c); p.limb(i % 2 ? a : b, y + 1, i % 2 ? b : a, y + h - 1, 2, 2, c); }
  p.rect(x + w - 2, y, 2, h, c);
}
export function mast(p: Pix, x: number, y: number, w: number, h: number, c: Color, pitch = w): void {
  p.rect(x, y, 2, h, c); p.rect(x + w - 2, y, 2, h, c);
  const n = Math.max(1, Math.round(h / pitch)), d = h / n;
  for (let i = 0; i < n; i++) { const a = y + i * d, b = a + d; p.rect(x, a, w, 1, c); p.limb(i % 2 ? x + 1 : x + w - 1, a, i % 2 ? x + w - 1 : x + 1, b, 1.6, 1.6, c); }
}
