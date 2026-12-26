import type { Color, Pix } from '../pix.ts';
import { Sprite } from './raster.ts';

export interface PigeonPose {
  /** Ground under the bird. */
  x: number; y: number;
  facing: 1 | -1;
  /** 1 is about 18px long. */
  scale: number;
  /** Cycles: one unit is one full step pair, peck or wingbeat. */
  phase: number;
  rim?: Color;
  mode?: 'walk' | 'stand' | 'peck' | 'fly';
  spin?: number;
}
const W = 320, H = 260, CX = W / 2, CY = 160;
const spr = new Sprite(W, H);
let k = 1, f = 1, c = 1, s = 0, dx = 0, dy = 0;
const X = (x: number, y: number) => CX + x * k * f * c + y * k * s + dx;
const Y = (x: number, y: number) => CY + x * k * f * s - y * k * c + dy;
function poly(p: readonly number[], ox: number, oy: number, tone: Color): void {
  for (let i = 0; i < p.length; i += 2) spr.pt(X(p[i] + ox, p[i + 1] + oy), Y(p[i] + ox, p[i + 1] + oy));
  spr.fill(tone);
}
// Units: 18 to the bird's length.
const BODY = [-10.4, 4.6, -10, 5.6, -6.4, 7.6, -3.4, 10.2, 0.4, 9.9, 3.6, 7.6, 3.4, 6.2, 1.8, 3.6, -2.2, 2.9, -5.4, 4, -8, 5.2];
const WING = [-7, 7.2, -1.4, 9, 0.9, 6.9, -2.6, 4.9, -6.2, 5.6];
const SLOT = [-4.4, 6.9, -0.6, 6.9, -3.2, 5.7];
const HEAD = [-1.8, 1.5, -1.6, 3.2, 0.7, 3.2, 1.7, 2.2, 1.7, 0.4, 0.9, -0.4, -2.1, 0.2];
const BEAK = [1.6, 2, 4.4, 0.8, 1.6, 0.4];

/** The street pigeon. It stays the calmest creature in the city at any size. */
export function drawPigeon(dst: Pix, b: PigeonPose): void {
  const mode = b.mode ?? 'walk', p = b.phase - Math.floor(b.phase), a = b.spin ?? 0, wx = b.x - dst.ox, wy = b.y - dst.oy;
  k = b.scale; f = b.facing; c = Math.cos(a); s = Math.sin(a); dx = wx - Math.round(wx); dy = wy - Math.round(wy);
  spr.clear();
  const fly = mode === 'fly', walk = mode === 'walk', bob = walk ? Math.abs(Math.sin(p * Math.PI * 2)) * 0.35 : 0;
  // The head holds still while the body catches up, then darts forward: twice per step pair.
  const h = (p * 2) % 1, dart = walk ? (h < 0.7 ? 0.7 - h * 2 : -0.7 + ((h - 0.7) / 0.3) * 1.4) : 0;
  const dip = mode === 'peck' ? Math.pow(Math.max(0, Math.sin(p * Math.PI * 2)), 0.5) : 0, tap = dip > 0.8 ? Math.abs(Math.sin(p * Math.PI * 12)) * 0.7 : 0;
  const hx = 3.6 + dart + dip * 3 + (fly ? 1.6 : 0), hy = 11.6 + bob - dip * (10 - tap) - (fly ? 1.6 : 0);
  const leg = (q: number, tone: Color) => {
    q -= Math.floor(q);
    // Planted for the first half, then lifted and tucked through.
    const fx = q < 0.5 ? 2.1 - q * 8.4 : -2.1 + (q - 0.5) * 8.4, fy = q < 0.5 ? 0 : Math.sin((q - 0.5) * Math.PI * 2) * 1.5, kx = -0.9 + fx * 0.35 - (q < 0.5 ? 0.5 : 0);
    bone(-0.4, 3.6 + bob, kx, 2 + fy * 0.6, fx - 0.5, fy + 0.3, 0.75, tone);
    poly(FOOT, fx, fy, tone);
  };
  if (fly) { bone(-1.5, 4, -3.5, 2.7, -6, 3.2, 0.7, 0xa84a3c); } else if (walk) { leg(p + 0.5, 0xa84a3c); leg(p, 0xc85848); } else { leg(0.36, 0xa84a3c); leg(0.14, 0xc85848); }
  if (fly) wing(p, 0x584c66, -0.8);
  poly(BODY, 0, bob, 0x7e7088);
  // Neck: iridescent green, stretching between the breast and wherever the head has gone.
  const bx = 1.7, bh = 8 + bob, tx = hx - 0.4, th = hy + 1.1, nl = Math.hypot(tx - bx, th - bh) || 1, ux = (th - bh) / nl, uy = (bx - tx) / nl;
  const n = (x: number, y: number, w: number) => spr.pt(X(x + ux * w, y + uy * w), Y(x + ux * w, y + uy * w));
  n(bx, bh + 0.5, -2.2 + dip * 0.7); n(tx, th, -1.9); n(tx, th, 1.9); n(bx, bh - 0.9, 2.1);
  spr.fill(0x4c8270);
  poly(BEAK, hx, hy, 0xe0a848); poly(HEAD, hx, hy, 0x7e7088);
  if (k > 1.6) { spr.blob(X(hx + 0.6, hy + 1.5), Y(hx + 0.6, hy + 1.5), 0.85 * k, 0xff9030); spr.blob(X(hx + 0.7, hy + 1.5), Y(hx + 0.7, hy + 1.5), 0.42 * k, 0x181018); } else { spr.blob(X(hx + 0.6, hy + 1.5), Y(hx + 0.6, hy + 1.5), 1, 0xff9030); poly(DOT, hx, hy, 0x181018); }
  if (fly) wing(p, 0x7e7088, 0); else { poly(WING, 0, bob, 0x544a62); poly(SLOT, 0, bob, 0x30283c); }
  if (b.rim !== undefined) spr.rim(b.rim, 0.5);
  spr.stamp(dst, Math.round(wx) - CX, Math.round(wy) - CY, 1);
}
const FOOT = [-1, 0.7, 0.4, 0.7, 1.9, 0.6, 1.9, 0, -1, 0];
const DOT = [0.6, 2, 1.5, 2, 1.5, 1, 0.6, 1];
function bone(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, w: number, tone: Color): void {
  const v = Math.max(1, w * k);
  spr.limb(X(x0, y0), Y(x0, y0), X(x1, y1), Y(x1, y1), X(x2, y2), Y(x2, y2), v, v, v, tone);
}
/** One flapping wing: the tip lags the wrist, so the stroke bends like a real one. */
function wing(p: number, tone: Color, off: number): void {
  const up = Math.sin(p * Math.PI * 2), late = Math.sin(p * Math.PI * 2 - 0.9);
  const wx = -1.4 + off, wy = 8.4 + up * 4.6, ex = -4.6 + off, ey = wy + late * 5.4;
  const q = (x: number, y: number) => spr.pt(X(x, y), Y(x, y));
  q(1.8 + off, 8.4); q(wx + 1.6, wy + 1); q(ex, ey); q(ex - 0.8, ey - 1); q(wx - 2.6, wy - 0.6); q(-5 + off, 7);
  spr.fill(tone);
  q(1.2 + off, 8.2); q(wx + 0.8, wy); q(ex + 0.4, ey - 0.6); q(wx - 1.6, wy - 0.4); q(-3.6 + off, 7);
  spr.fill(0x544a62);
}
