import type { Core, Crate, Pin, Player } from '../../sim/types.ts';
import { PLAYER } from '../palette.ts';
import { mix, type Color, type Pix, type Pt } from '../pix.ts';
import { text } from '../font.ts';

/** The Save Point: floppy-disk face on a dark plinth. x,y is the middle of its foot. */
export function drawSavePoint(p: Pix, x: number, y: number, flash: number, t: number, calm: boolean): void {
  x = Math.round(x); y = Math.round(y);
  p.poly([[x - 13, y - 37], [x + 15, y - 37], [x + 18, y], [x - 17, y]], 0x265258);
  p.poly([[x - 13, y - 37], [x + 5, y - 37], [x + 6, y], [x - 17, y]], 0x12262e);
  p.glow(x, y - 25, flash > 0 ? 40 : 34.5, 0x9dfff1, flash > 0 ? 0.15 : 0.095, 3);
  const f = flash > 0.25 ? 0xffffff : flash > 0 ? 0xd8ffff : 0x9dfff1, hi = flash > 0 ? 0xffffff : 0xadffff, dark = 0x26484d, ink = 0x5a9f95;
  p.rect(x - 10, y - 33, 20, 1, f); p.rect(x - 11, y - 32, 22, 13, f); p.rect(x - 12, y - 20, 24, 5, f);
  p.rect(x - 10, y - 32, 20, 14, hi);
  p.rect(x - 5, y - 33, 10, 7, dark);
  p.rect(x - 8, y - 23, 17, 2, ink); p.rect(x - 8, y - 20, 13, 2, ink);
  // The slot blinks between waiting and ready; steady when flashing is reduced.
  p.rect(x - 4, y - 10, 10, 3, flash > 0 || (!calm && t % 1.6 < 0.5) ? 0x9dfff1 : 0xe07c4a);
}

/** Faceted diamond turning on its axis, in a warm stepped halo. */
export function drawCore(p: Pix, x: number, y: number, turn: number, k = 1): void {
  x = Math.round(x); y = Math.round(y);
  const s = (Math.abs(Math.cos(turn)) * 4.6 + 3) * k, h = 7.5 * k;
  p.glow(x, y, 16.5 * k, 0xffd890, 0.1);
  p.poly([[x, y - h], [x, y + h], [x - s, y]], 0xffbf40);
  p.poly([[x, y - h], [x + s, y], [x, y + h]], 0xffff9c);
  p.poly([[x - 1, y], [x - 1, y - h * 0.5], [x, y - h], [x + s * 0.55, y - 1], [x + s * 0.4, y]], 0xfffff4);
}

const CRATES: [Color, Color][] = [[0xc86838, 0xdb935c], [0xd6a647, 0xf1c356], [0x3f7a6e, 0x829d7f]];
/** Flat box with a lit facet rising from its base. */
export function drawCrate(p: Pix, c: Crate): void {
  const [base, lit] = CRATES[c.id % CRATES.length], h = c.w / 2, cs = Math.cos(c.angle), sn = Math.sin(c.angle);
  const q = Math.abs(sn * cs) < 0.03;
  const at = (u: number, v: number): Pt => [c.x + u * cs - v * sn, c.y + u * sn + v * cs];
  if (q) p.rect(c.x - h, c.y - h, c.w, c.h, base); else p.poly([at(-h, -h), at(h, -h), at(h, h), at(-h, h)], base);
  p.poly([at(-h, h), at(0, -h * 0.05), at(h, h)], lit);
}

/** Pin on its stem; `up` is the side the head points to. */
export function drawPin(p: Pix, pin: Pin, up: 1 | -1): void {
  const x = Math.round(pin.x), foot = Math.round(pin.y + up * 12), head = foot - up * 19;
  p.glow(x, head, 14, 0xff8a70, 0.12, 3);
  p.rect(x - 1, Math.min(foot, head), 2, 19, 0xfffaf0);
  p.disc(x, head, 3.6, 0xff6f50);
}
/** The edge of a bubble. Its outer ring is magenta only while there is a glitch to hold back. */
export function drawBubble(p: Pix, pin: Pin, against: Color): void {
  const { x, y, r } = pin;
  p.ring(x, y, r + 2, 2, against); p.ring(x, y, r, 2, 0xf4fff0);
  if (r < 24) return;
  let px = 0, py = 0;
  for (let i = 0; i <= 14; i++) {
    const a = Math.PI * (1.1 + (0.29 * i) / 14), nx = x + Math.cos(a) * (r - 8), ny = y + Math.sin(a) * (r - 8);
    if (i) { p.line(px, py, nx, ny, 0xf0f0ff, 0.45); p.line(px + 1, py, nx + 1, ny, 0xf0f0ff, 0.35); }
    px = nx; py = ny;
  }
}

export interface Mark { x: number; y: number; up: number; c: Color; n: number; }
/** Small tags by every head, pushed apart when rivals bunch up. */
export function drawMarkers(p: Pix, marks: Mark[], lo: number, hi: number): void {
  const done: Mark[] = [];
  for (const m of [...marks].sort((a, b) => a.x - b.x)) {
    const h = m.n ? 15 : 7, dir = m.up;
    for (let guard = 0; guard < 6; guard++) {
      const o = done.find((d) => Math.abs(d.x - m.x) < (d.n || m.n ? 11 : 9) && Math.abs(d.y - m.y) < h);
      if (!o) break;
      m.y = o.y - dir * h;
    }
    // A stack that would leave the picture folds back over the figures.
    m.y = Math.max(lo + 12, Math.min(hi - 12, m.y));
    done.push(m);
    const x = Math.round(m.x), y = Math.round(m.y);
    for (let i = -1; i < 5; i++) { const q = Math.min(4, i + 1); p.rect(x - q, y - dir * i, q * 2 + 1, 1, 0x0a0a14); }
    for (let i = 0; i < 4; i++) p.rect(x - i, y - dir * i, i * 2 + 1, 1, m.c);
    if (!m.n) continue;
    const ty = dir > 0 ? y - 13 : y + 5;
    p.rect(x - 5, ty - 1, 11, 11, 0x0a0a14); p.rect(x - 4, ty, 9, 9, m.c);
    text(p, String(m.n), x - 2, ty + 1, 0x0a0a14);
  }
}
/** Arrow on the frame for someone outside it. */
export function drawEdgeArrow(p: Pix, q: Player, v: { x: number; y: number; w: number; h: number }): void {
  const m = 12, x = Math.max(v.x + m, Math.min(v.x + v.w - m, q.x)), y = Math.max(v.y + m, Math.min(v.y + v.h - m, q.y));
  const dx = q.x - x, dy = q.y - y, l = Math.hypot(dx, dy) || 1, u = dx / l, n = dy / l, c = PLAYER[q.char];
  const tri = (k: number, col: Color) => p.poly([[x + u * k * 1.3, y + n * k * 1.3], [x - n * k - u * k * 0.6, y + u * k - n * k * 0.6], [x + n * k - u * k * 0.6, y - u * k - n * k * 0.6]], col);
  tri(8, 0x0a0a14); tri(5.5, c);
}
export const dustColour = (rim: Color): Color => mix(rim, 0x8f9894, 0.6);
export const coreTurn = (c: Core, t: number): number => t * 2.4 + c.id * 1.3;
