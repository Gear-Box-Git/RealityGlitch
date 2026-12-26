/** What each glitch does to motion at a spot. Everything here is switched off inside a Pin. */
import { WORLD_H, WORLD_W, type Body } from './types.ts';
import type { World } from './world.ts';
import { GRAVITY } from './chars.ts';
import { embedded } from './physics.ts';

export const gdirAt = (w: World, x: number, y: number): 1 | -1 => (w.glitchAt('gravity', x, y) ? -1 : 1);

/** Strength of gravity here, always positive; reversed and leaking together make a gentle rise. */
export const gravityAt = (w: World, x: number, y: number): number => GRAVITY * (w.glitchAt('leak', x, y) ? 0.4 : 1);

/** Speed of time here. */
export function rateAt(w: World, x: number, y: number): number {
  if (!w.timeBands.length || !w.glitchAt('time', x, y)) return 1;
  for (const b of w.timeBands) if (x >= b.x && x < b.x + b.w) return b.rate;
  return 1;
}

/** Multiplier on grip: walking, stopping and crates all lose it together. */
export const gripAt = (w: World, x: number, y: number): number => (w.glitchAt('ice', x, y) ? 0.06 : 1);

/** Sideways speed the world itself gives a body here (tilt). */
export const slideAt = (w: World, x: number, y: number): number => (w.glitchAt('tilt', x, y) ? w.tilt * 62 : 0);

/** Magnetic pull on one rival, as a sideways speed and an upward/downward acceleration. */
export function magnetOn(w: World, id: number): { vx: number; ay: number } {
  const p = w.players[id], out = { vx: 0, ay: 0 };
  if (!w.glitchAt('magnet', p.x, p.y)) return out;
  for (const q of w.players) {
    if (q === p || q.dead > 0 || w.inPin(q.x, q.y)) continue;
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
    if (d > MAGNET_RANGE || (w.magnetPole > 0 && Math.abs(dx) < 14)) continue;
    const k = (1 - d / MAGNET_RANGE) * w.magnetPole;
    // Two rivals in exactly the same spot are told apart by id.
    out.vx += (Math.abs(dx) < 1 ? Math.sign(q.id - id) : dx / Math.max(d, 1)) * k * 130;
    out.ay += (dy / Math.max(d, 1)) * k * 420;
  }
  out.vx = Math.max(-120, Math.min(120, out.vx));
  return out;
}
export const MAGNET_RANGE = 190;

/** Edges joined: carry a body round to the far side. Returns true when it moved. */
export function wrap(w: World, b: Body): boolean {
  const x0 = b.x, y0 = b.y;
  if (!w.glitchAt('edges', Math.max(0, Math.min(WORLD_W, x0)), Math.min(WORLD_H, y0))) return false;
  if (b.x < 0) b.x += WORLD_W; else if (b.x > WORLD_W) b.x -= WORLD_W;
  if (b.y - b.h / 2 > WORLD_H && b.vy > 0) b.y = b.h / 2 + 1;
  if (b.x === x0 && b.y === y0) return false;
  // A far side that is walled up stays shut.
  if (embedded(w, b)) { b.x = Math.max(0, Math.min(WORLD_W, x0)); b.y = y0; if (b.x !== x0) b.vx = 0; return false; }
  w.fx('wrap', b.x, b.y);
  return true;
}
