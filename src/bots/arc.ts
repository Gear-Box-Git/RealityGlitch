import { CHARS, GRAVITY } from '../sim/chars.ts';
import { WORLD_H, WORLD_W, type CharId } from '../sim/types.ts';

/**
 * A pocket copy of the jump physics. The navigation graph asks "would this leap land?" and the
 * bot then flies the leap with the same steering, so what was checked is what happens.
 * Everything here is in body space: y grows in the direction this body falls.
 */
export interface Kit {
  char: CharId;
  w: number; h: number;
  run: number; air: number; ground: number;
  jump: number;
  /** Take-off speed from the frame's ceiling, which can differ. */
  jumpTop: number;
  /** Left and right edges of the stage lead to each other. */
  wrap: boolean;
  /** Pull of gravity as felt, px/s^2. */
  g: number;
  gdir: 1 | -1;
}
export interface Rect { x0: number; x1: number; y0: number; y1: number; oneway: boolean; liquid: boolean; }

export type Leap = 'jump' | 'double' | 'flip' | 'wall' | 'dash' | 'float' | 'blink' | 'fall' | 'drop' | 'wrap';

export function makeKit(char: CharId, scale: number, gdir: 1 | -1, load: number, gravity: number, jump = 0, jumpTop = 0, wrap = false): Kit {
  const c = CHARS[char], size = Math.sqrt(scale);
  const v = jump || c.jump * Math.sqrt(size);
  return {
    char, gdir, wrap, w: 14 * scale, h: 44 * scale,
    run: c.run * size * load, air: c.airAccel, ground: c.accel,
    jump: v, jumpTop: jumpTop || v, g: GRAVITY * gravity,
  };
}
export const rise = (k: Kit, v = k.jump) => (v * v) / (2 * k.g);

/** A body in flight. `y` is the feet. */
export interface Flight {
  x: number; y: number; vx: number; vy: number;
  wall: number; airJumps: number; ready: boolean; float: number;
  /** Seconds left of a dash, and its direction. */
  dash: number; dx: number; dy: number;
}
export interface Aim {
  /** Where to come down, and the face to land on. */
  x: number; y: number;
  /** Landing ledge is solid, so go round its edge: the x to wait at until the feet clear it. */
  hold: number | null;
}
export interface Stick { x: number; hold: boolean; tap: boolean; act: boolean; ax: number; ay: number; }
const stick: Stick = { x: 0, hold: false, tap: false, act: false, ax: 0, ay: 0 };

/** Speed that still allows stopping at a point `dx` away. */
export const glide = (dx: number, dec: number, run: number) => Math.sign(dx) * Math.min(run, Math.sqrt(2 * dec * Math.abs(dx)));

/** What the pilot does with the controls in mid-air. Shared by the planner and the live bot. */
export function pilot(k: Kit, f: Flight, how: Leap, aim: Aim): Stick {
  const s = stick;
  const below = f.y > aim.y + 1;
  const tx = below && aim.hold !== null ? aim.hold : aim.x;
  const dx = tx - f.x;
  s.x = Math.abs(dx) < 2 ? 0 : glide(dx, k.air * 0.7, k.run) / k.run;
  s.hold = f.vy < 0 || (how === 'float' && Math.abs(aim.x - f.x) > 10);
  s.tap = false; s.act = false; s.ax = 0; s.ay = 0;
  // Is falling freely from here enough to get there?
  const drop = aim.y - f.y;
  const t = drop > 0 ? (-f.vy + Math.sqrt(f.vy * f.vy + 2 * k.g * drop)) / k.g : f.vy < 0 && f.vy * f.vy / (2 * k.g) > -drop ? 2 * -f.vy / k.g : 0;
  const short = drop <= 0 ? f.vy > -50 || t === 0 : Math.abs(aim.x - f.x) - 6 > Math.abs(f.vx) * t * 0.5 + k.run * t * 0.5;
  if (short && f.vy > -50) {
    if ((how === 'double' || how === 'flip') && f.airJumps > 0) s.tap = true;
    else if (how === 'flip' && f.ready) s.act = true;
    else if ((how === 'dash' || how === 'blink') && f.ready) {
      const ux = aim.x - f.x;
      s.act = true; s.ax = Math.abs(ux) > 12 ? Math.sign(ux) : 0; s.ay = drop < 4 || s.ax === 0 ? -1 : 0;
    }
  }
  if (how === 'wall' && f.wall !== 0 && f.vy > -90 && below) s.tap = true;
  return s;
}

const DT = 1 / 60;
const toward = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));

/** Fly it in the head. Returns seconds in the air, or -1 when it does not come down on the wanted face. */
export function fly(k: Kit, rects: readonly Rect[], f: Flight, how: Leap, aim: Aim, x0: number, x1: number): number {
  const hw = k.w / 2;
  let dropping = how === 'drop' ? 6 : 0;
  for (let n = 1; n < 210; n++) {
    const s = pilot(k, f, how, aim);
    if (s.tap) {
      if (how === 'wall') { f.vx = -f.wall * 210; f.vy = -k.jump; f.wall = 0; } else { f.airJumps--; f.vy = -k.jump * 0.9; }
    } else if (s.act) {
      f.ready = false;
      if (how === 'flip') f.vy = -400;
      else if (how === 'dash') { const l = Math.hypot(s.ax, s.ay); f.dash = 0.17; f.dx = s.ax / l; f.dy = s.ay / l; }
      else if (!blinkTo(k, rects, f, s.ax, s.ay)) return -1;
    }
    if (f.dash > 0) {
      f.dash -= DT; f.vx = f.dx * 430; f.vy = f.dy * 400;
      if (f.dash <= 0) { f.vx *= 0.45; f.vy *= 0.4; }
    } else {
      f.vx = toward(f.vx, s.x * k.run, k.air * DT);
      const falling = f.vy > 0;
      if (falling && s.hold && k.char === 'null' && f.float > 0) { f.float -= DT; f.vy = toward(f.vy, 34, 1500 * DT); }
      else if (falling && f.wall !== 0 && s.x * f.wall > 0 && k.char === 'vex') f.vy = toward(f.vy, 70, 2000 * DT) + k.g * DT;
      else f.vy = Math.min(520, f.vy + k.g * DT * (falling ? 1.12 : 1));
    }
    f.wall = 0;
    const nx = f.x + f.vx * DT;
    f.x = nx;
    if (nx < hw || nx > WORLD_W - hw) { f.x = nx < hw ? hw : WORLD_W - hw; f.wall = nx < hw ? -1 : 1; f.vx = 0; }
    for (const r of rects) {
      if (r.oneway || r.liquid) continue;
      if (f.x + hw > r.x0 + 0.01 && f.x - hw < r.x1 - 0.01 && f.y > r.y0 + 5 && f.y - k.h < r.y1) {
        const left = f.x < (r.x0 + r.x1) / 2;
        f.x = left ? r.x0 - hw : r.x1 + hw; f.wall = left ? 1 : -1; f.vx = 0;
      }
    }
    const y0 = f.y;
    f.y += f.vy * DT;
    if (dropping > 0) dropping -= 1;
    for (const r of rects) {
      if (f.x + hw <= r.x0 + 0.01 || f.x - hw >= r.x1 - 0.01) continue;
      if (f.vy >= 0) {
        if (y0 <= r.y0 + 2.5 && f.y >= r.y0 && !(dropping > 0 && r.oneway)) {
          return Math.abs(r.y0 - aim.y) < 4.5 && f.x > x0 - hw && f.x < x1 + hw ? n * DT : -1;
        }
      } else if (!r.oneway && !r.liquid && f.y - k.h < r.y1 && y0 > r.y1) { f.y = r.y1 + k.h; f.vy = 0; }
    }
    if (k.gdir > 0 && f.y < k.h) f.vy = Math.max(0, f.vy);
    // Sunk below the target with nothing left to climb with.
    if (f.vy > 0 && f.y > aim.y + 6 && how !== 'wall' && !(f.ready && (how === 'dash' || how === 'blink' || how === 'flip')) && !(f.airJumps > 0 && how === 'double')) return -1;
    if (f.y > (k.gdir > 0 ? WORLD_H + 20 : 0) + 4) return -1;
  }
  return -1;
}

/** Null's blink: the furthest free spot up to 84 px along the direction. */
export function blinkTo(k: Kit, rects: readonly Rect[], f: Flight, ax: number, ay: number): boolean {
  const l = Math.hypot(ax, ay) || 1;
  for (let d = 84; d >= 12; d -= 6) {
    const x = Math.max(k.w, Math.min(WORLD_W - k.w, f.x + (ax / l) * d)), y = f.y + (ay / l) * d;
    if (k.gdir > 0 ? y < k.h || y > WORLD_H - 10 + k.h / 2 : y > 0 || y < k.h / 2 - WORLD_H + 10) continue;
    if (rects.some((r) => !r.oneway && !r.liquid && x + k.w / 2 > r.x0 && x - k.w / 2 < r.x1 && y > r.y0 && y - k.h < r.y1)) continue;
    f.x = x; f.y = y; f.vx = (ax / l) * 120; f.vy = (ay / l) * 60;
    return true;
  }
  return false;
}
