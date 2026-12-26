import type { CharId } from '../../sim/types.ts';
import { BUILD, reset, type Joints } from './joints.ts';

export type FigureState =
  | 'idle' | 'menuIdle' | 'run' | 'menuRun' | 'skid' | 'jump' | 'fall' | 'land' | 'wall' | 'float' | 'swim'
  | 'act' | 'hit' | 'tumble' | 'crouch' | 'victory' | 'defeat';
export const STATES: readonly FigureState[] = ['idle', 'menuIdle', 'run', 'menuRun', 'skid', 'jump', 'fall', 'land', 'wall', 'float', 'swim', 'act', 'hit', 'tumble', 'crouch', 'victory', 'defeat'];

/** Everything the figure needs to pose itself. Built from a Player, or by hand for menus. */
export interface Pose {
  char: CharId;
  facing: 1 | -1;
  /** Body rotation in radians; pi is standing on the ceiling. */
  spin: number;
  scale: number;
  /** Forward speed, and speed towards the feet. */
  vx: number; vy: number;
  grounded: boolean;
  wet: boolean;
  wall: -1 | 0 | 1;
  /** Stride phase in radians, advanced by distance covered (see strideStep). */
  stride: number;
  carrying: number;
  /** 0..1 through the special move, 1..2 through its follow-through, or -1. */
  act: number;
  /** Aim of the special: forwards, and towards the feet. */
  actX: number; actY: number;
  stun: number;
  t: number;
  /** Force a state instead of deriving one, for menus and the results screen. */
  state?: FigureState;
  /** 0..1 progress for one-shot states (land). */
  k?: number;
  /** Null's screen may only turn magenta while this is set. */
  glitched?: boolean;
  /** World y of a liquid surface: whatever is below it is hidden. */
  water?: number;
  /** Left by a FigureAnimator: blended joints, scarf nodes and so on. */
  live?: Live;
}
export interface Live {
  j: Joints;
  /** Turn squeeze: 1 or -1 when settled, passing quickly through the middle in a turn. */
  turn: number;
  /** Scarf nodes in world pixels, x then y, as they were with the actor at x,y. */
  scarf: Float64Array | null;
  x: number; y: number;
  /** Where Null blinked from, and how far that image has dissolved (1 is gone). */
  ghostX: number; ghostY: number; ghost: number;
}

const TAU = Math.PI * 2;
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (v: number) => { v = clamp(v); return v * v * (3 - 2 * v); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 0 at a stroll, 1 at a full sprint. */
export const effort = (speed: number, scale: number): number => clamp((Math.abs(speed) / Math.sqrt(scale) - 25) / 105);
const SPAN = 42;
const span = (r: number) => SPAN * (0.45 + 0.55 * r);
/** Share of the cycle each foot spends on the ground: over half when walking, less at a sprint. */
const stance = (r: number) => 0.54 - 0.18 * r;
/** Radians of stride for a distance in world pixels. Matches the planted foot exactly, so nothing slides. */
export const strideStep = (char: CharId, speed: number, scale: number, dist: number): number => {
  const r = effort(speed, scale);
  return (Math.abs(dist) / (0.5 * scale * BUILD[char].size)) * (stance(r) / span(r)) * TAU;
};

// Recovering ankle at a sprint: time, x, height, shoe pitch.
const SWING = [0, 0, 0, 0, 0.18, -30, 15, 1.2, 0.4, -21, 27, 1.45, 0.66, -3, 20, 0.9, 0.85, 15, 14, 0.1, 1, 0, 0, 0];
const foot = { x: 0, y: 0, a: 0 };
/** Ankle for one leg at phase 0..1 (0 is contact). The planted part pivots on the ball of the foot. */
function gait(phase: number, r: number): void {
  const p = phase - Math.floor(phase), s = stance(r), d = span(r), front = d * 0.55 + 2;
  const planted = (u: number) => {
    const a = 0.95 * Math.pow(clamp((u - 0.5) * 2), 1.4), ball = front - d * u;
    foot.a = a; foot.x = ball - 8 * Math.cos(a) + 5 * Math.sin(a); foot.y = 8 * Math.sin(a) + 5 * Math.cos(a);
  };
  if (p < s) { planted(p / s); return; }
  const u = (p - s) / (1 - s), lift = 0.3 + 0.7 * r, wide = d / SPAN;
  planted(1);
  const x0 = foot.x, y0 = foot.y, a0 = foot.a;
  planted(0);
  const x1 = foot.x, y1 = foot.y;
  let i = 0;
  while (u > SWING[(i + 1) * 4]) i++;
  const key = (n: number, c: number): number => {
    if (n <= 0) return c === 1 ? x0 : c === 2 ? y0 : a0;
    if (n >= 5) return c === 1 ? x1 : c === 2 ? y1 : 0;
    const v = SWING[n * 4 + c];
    return c === 1 ? v * wide : c === 2 ? 5 + (v - 5) * lift : v * lift;
  };
  const t0 = SWING[i * 4], t1 = SWING[i * 4 + 4], w = (u - t0) / (t1 - t0);
  const curve = (c: number) => {
    const a = key(i - 1, c), b = key(i, c), e = key(i + 1, c), f = key(i + 2, c);
    return b + 0.5 * w * (e - a + w * (2 * a - 5 * b + 4 * e - f + w * (3 * (b - e) + f - a)));
  };
  foot.x = curve(1); foot.y = Math.max(5, curve(2)); foot.a = curve(3);
}

export function stateOf(q: Pose): FigureState {
  if (q.state) return q.state;
  if (q.stun > 0) return 'hit';
  if (q.act >= 0) return 'act';
  if (q.wet) return 'swim';
  if (!q.grounded) {
    if (q.char === 'vex' && q.wall !== 0 && q.vy > 0) return 'wall';
    if (q.char === 'null' && q.vy > 0 && q.vy < 60) return 'float';
    return q.vy < 0 ? 'jump' : 'fall';
  }
  return Math.abs(q.vx) > 12 ? 'run' : 'idle';
}

/** Write the joints for a pose. Pure: the same pose always gives the same joints. */
export function solve(q: Pose, j: Joints): void {
  const s = stateOf(q), t = q.t;
  reset(j);
  if (q.char === 'zip') zip(q, j, s, t); else if (q.char === 'null') nul(q, j, s, t); else walker(q, j, s, t);
  if (q.carrying > 0 && s !== 'act' && s !== 'hit') carry(q, j, s, t);
}

function carry(q: Pose, j: Joints, s: FigureState, t: number): void {
  const wob = s === 'run' ? Math.cos(q.stride * 2) * 0.05 : Math.sin(t * 2) * 0.03, both = q.char === 'brick' || q.carrying > 1;
  j.nu = 2.95 + wob; j.ne = 0.14;
  if (both) { j.fu = 3.1 + wob; j.fe = 0; }
  if (q.char === 'brick') { j.nu = 3.0 + wob; j.lean *= 0.75; }
}

function walker(q: Pose, j: Joints, s: FigureState, t: number): void {
  const b = BUILD[q.char], big = q.char === 'brick', breath = Math.sin(t * 2.1);
  const feet = (nx: number, ny: number, na: number, fx: number, fy: number, fa: number) => { j.nx = nx; j.ny = ny; j.na = na; j.fx = fx; j.fy = fy; j.fa = fa; };
  const arms = (nu: number, ne: number, fu: number, fe: number) => { j.nu = nu; j.ne = ne; j.fu = fu; j.fe = fe; };
  const drop = Math.max(-1, Math.min(1, q.vy / 260));
  switch (s) {
    case 'run': case 'menuRun': {
      const v = s === 'menuRun' ? 175 : q.vx, scale = s === 'menuRun' ? 1 : q.scale, r = effort(v, scale), p = q.stride / TAU;
      const st = stance(r), c = Math.cos(q.stride - 0.35);
      gait(p, r); feet(foot.x, foot.y, foot.a, 0, 0, 0);
      gait(p + 0.5, r); j.fx = foot.x; j.fy = foot.y; j.fa = foot.a;
      j.hy = b.hip - 1 - 2.4 * r - Math.cos(2 * TAU * (p - st * 0.55)) * (0.6 + 1.6 * r);
      j.lean = (big ? 0.12 : 0.06) + (big ? 0.22 : 0.23) * r + Math.cos(q.stride * 2) * 0.03;
      j.nod = -j.lean * 0.75;
      const swing = 0.25 + 0.55 * r;
      if (big) arms(0.3 - c * swing, 0.16 + 0.34 * r + c * 0.12 * r, 0.1 + c * swing, 0.25 + 0.75 * r - c * 0.2 * r);
      else arms(0.08 - c * swing, 0.35 + 0.65 * r + c * 0.26 * r, 0.08 + c * swing, 0.35 + 0.65 * r - c * 0.26 * r);
      j.sway = 0.35 + 0.65 * r + Math.sin(q.stride * 2) * 0.06;
      return;
    }
    case 'skid':
      j.hx = -7; j.hy = b.hip - 9; j.lean = -0.28; j.nod = 0.2;
      feet(15, 6.5, -0.3, -7, 5.5, 0.1); arms(0.9, 0.7, -0.9, 0.5); j.sway = -0.3;
      return;
    case 'jump': case 'fall': {
      // One curve from push-off through the apex to reaching for the ground.
      const up = clamp(-drop), down = clamp(drop), mid = 1 - up - down, kick = Math.sin(t * 9) * 1.5;
      j.hy = b.hip; j.lean = 0.28 * up + 0.2 * mid + 0.08 * down; j.nod = -0.25 * up + 0.22 * down;
      feet(13 * up + 14 * mid + 9 * down, j.hy - (17 * up + 19 * mid + 31 * down), 0.35 * up + 0.2 * mid - 0.1 * down,
        -19 * up - 17 * mid - 10 * down + kick, j.hy - (29 * up + 20 * mid + 27 * down), 1.1 * up + 1.2 * mid + 0.75 * down);
      if (big) arms(1.5 * up + 1.2 * mid + 1.9 * down, 0.45, -0.6 * up - 1.0 * mid - 1.9 * down, 0.5 * up - 0.4 * down);
      else arms(2.3 * up + 1.5 * mid + 2.1 * down, 0.3, -0.7 * up - 1.1 * mid - 1.75 * down, 0.7 * up + 0.2 * mid - 0.5 * down);
      j.sway = 0.45 + 0.4 * clamp(q.vx / 160); j.rise = down * 0.9 - up * 0.25;
      return;
    }
    case 'land': {
      const k = 1 - smooth(q.k ?? 0);
      j.hy = b.hip - 17 * k; j.hx = -3 * k; j.lean = 0.12 + 0.55 * k; j.nod = -0.35 * k;
      feet(9, 5, 0, -9, 5 + 4 * k, 0.45 * k); if (big) arms(0.35 + 0.75 * k, 0.3 + 0.25 * k, -0.2 - 0.9 * k, 0.3); else arms(0.35 - 1.1 * k, 0.4 + 0.3 * k, -0.3 - 0.8 * k, 0.4);
      j.sway = 0.3; j.rise = 0.7 * k;
      return;
    }
    case 'wall':
      // Facing the wall, one palm and both soles against it.
      j.hx = -7; j.hy = b.hip - 4; j.lean = 0.1; j.nod = 0.15;
      feet(6, 27, -0.85, 6.5, 12, -0.95); arms(2.15, 0.35, 1.2, 0.95); j.sway = 0.4; j.rise = 0.8;
      return;
    case 'swim': {
      const p = Math.sin(t * 5), c = Math.cos(t * 5);
      j.hy = b.hip + breath; j.lean = 0.05 + p * 0.03; j.nod = -0.12;
      feet(5 + p * 7, 8 + c * 3, 0.7, -5 - p * 7, 8 - c * 3, 0.9);
      if (big) arms(2.85 + p * 0.16, 0.12 + c * 0.1, -2.6 + c * 0.16, -0.1 - p * 0.12);
      else arms(1.75 + p * 0.35, 0.35 + c * 0.25, -1.75 + p * 0.35, -0.3 + c * 0.2);
      j.sway = 0.2; j.rise = 0.5;
      return;
    }
    case 'act': if (big) punch(q, j); else slash(q, j); return;
    case 'hit':
      j.hy = b.hip; j.lean = -0.45; j.nod = -0.4;
      feet(17, 17 + Math.sin(t * 21) * 2, -0.4, 3, 9 + Math.cos(t * 21) * 2, 0.5);
      arms(1.9 + Math.sin(t * 19) * 0.2, 0.5, -1.9 + Math.cos(t * 19) * 0.2, -0.4); j.sway = -0.3; j.rise = 0.5;
      return;
    case 'tumble':
      j.hy = b.hip; j.lean = 0.25; j.nod = 0.1;
      feet(14 + Math.sin(t * 13) * 5, 20, 0.5, -15 + Math.cos(t * 13) * 5, 19, 1.2);
      arms(2.2 + Math.sin(t * 15) * 0.4, 0.5, -1.7 + Math.cos(t * 14) * 0.4, -0.5); j.sway = 0.6; j.rise = 0.8;
      return;
    case 'crouch':
      j.hx = -5; j.hy = 21 + breath * 0.4; j.lean = 0.5; j.nod = -0.35;
      feet(7, 5, 0, -8, 9, 0.5); if (big) arms(0.55, 0.45, -0.1, 0.1); else arms(0.5, 1.1, 0.2, 0.9); j.sway = 0.3; j.rise = 0.5;
      return;
    case 'victory': {
      const pump = Math.sin(t * 5);
      j.hy = b.hip - 1.5 + pump * 0.7; j.lean = -0.06; j.nod = -0.2; j.sway = 0.25;
      feet(9, 5, 0, -9, 5, 0);
      if (big) arms(2.45 + pump * 0.12, 0.35, -0.75, 1.9);
      else { arms(2.75 + pump * 0.05, 0.25, -0.75, 1.75); j.blade = 1; j.bladeA = -0.05; }
      return;
    }
    case 'defeat':
      j.nod = 0.5 + breath * 0.04; j.sway = 0.15;
      if (big) { j.hx = -4; j.hy = 21.5; j.lean = 0.42 + breath * 0.02; feet(12, 5, 0, -19, 9, 1.2); arms(0.7, 0.45, 0.45, 0.6); } else { j.hx = -3; j.hy = 22; j.lean = 0.3 + breath * 0.02; feet(11, 5, 0, -19, 10, 1.2); arms(0.75, 0.35, 0.1, 0.35); j.blade = 0.8; j.bladeA = -0.95; }
      return;
    default: {
      // Standing: slow breath, weight drifting from one hip to the other.
      const w = Math.sin(t * 0.7);
      j.hx = w * 1.2 - 0.5; j.hy = b.hip - 0.7 + breath * 0.45; j.lean = 0.02 + breath * 0.012 + w * 0.015; j.nod = 0.02 - breath * 0.02;
      if (big) { feet(4, 5, 0, -4.5, 5, 0); arms(0.2 + breath * 0.03, 0.12, -0.12 - breath * 0.02, 0.18); } else {
        feet(8.5, 5, 0, -9, 5, 0); arms(-0.02 + breath * 0.03, 0.3, -0.15, 0.35);
        if (s === 'menuIdle') { feet(12, 5, 0, -11, 5, 0); j.blade = 1; j.bladeA = 0.45; }
      }
      j.sway = 0.12 + Math.sin(t * 1.3) * 0.05;
    }
  }
}

/** Vex: a blink of coil, the blade through a wide arc, then a long skidding follow-through. */
function slash(q: Pose, j: Joints): void {
  const a = q.act, b = BUILD.vex, go = smooth(a / 0.55), out = smooth(a - 1), coil = 1 - smooth(a / 0.2);
  j.hx = -6 * coil + 2 * go; j.hy = b.hip - 7 - 4 * coil + 5 * out;
  j.lean = lerp(0.2, 0.75, go) - 0.6 * out; j.nod = -j.lean * 0.8;
  j.nx = lerp(6, 21, go) - 8 * out; j.ny = lerp(14, 11, go); j.na = -0.1;
  j.fx = lerp(-10, -29, go) + 14 * out; j.fy = lerp(8, 15, go) - 6 * out; j.fa = 1.25 - 0.7 * out;
  j.nu = lerp(3.9, 1.35, go) - 0.6 * out; j.ne = lerp(0.7, 0.05, go) + 0.35 * out;
  j.fu = lerp(0.9, -1.1, go) + 0.6 * out; j.fe = lerp(0.8, 0.1, go);
  j.blade = clamp(a * 9) * (1 - clamp((a - 1.55) * 3)); j.bladeA = lerp(0.6, -0.15, go);
  j.sway = 1.1; j.roll = clamp(q.actY, -1, 1) * 0.75 * (1 - out) * (0.3 + 0.7 * go);
}

/** Brick: the arm hauls the whole body back, then throws it forward and takes a while to stop. */
function punch(q: Pose, j: Joints): void {
  const a = q.act, b = BUILD.brick, wind = smooth(a / 0.3), hit = smooth((a - 0.3) / 0.22), back = smooth(a - 1);
  const w = wind * (1 - hit), h = hit * (1 - back);
  j.hx = -7 * w + 9 * h; j.hy = b.hip - 5 * w - 8 * h;
  j.lean = -0.2 * w + 0.42 * h + 0.03; j.nod = 0.15 * w - 0.3 * h;
  j.nx = 6 + 6 * w + 13 * h; j.ny = 5 + 5 * w; j.na = -0.2 * w;
  j.fx = -6 - 6 * w - 13 * h; j.fy = 5 + 4 * h; j.fa = 0.8 * h;
  j.nu = 0.2 - 1.55 * w + 1.35 * h; j.ne = 0.15 + 1.25 * w - 0.1 * h;
  j.fu = -0.1 + 1.3 * w - 1.1 * h; j.fe = 0.3 + 0.5 * w + 0.3 * h;
  if (!q.grounded) { j.ny += 8; j.fy += 6; }
}

function zip(q: Pose, j: Joints, s: FigureState, t: number): void {
  const r = clamp(Math.abs(q.vx) / 170), bob = Math.sin(t * 3.1) * 1.1, sq = Math.sin(t * 2.3);
  let crouch = 0, tilt = 0, nx = 11.5, fx = -12;
  j.by = 9.5 + bob; j.lean = 0.27 + sq * 0.015; j.nod = -0.12;
  j.nu = 0.42 + sq * 0.05; j.ne = 0.62; j.fu = -1.1 - sq * 0.05; j.fe = -0.42;
  j.sway = 0.2;
  switch (s) {
    case 'run': case 'menuRun': {
      const v = s === 'menuRun' ? 0.8 : r;
      crouch = 3.5 * v; j.lean += 0.14 * v; j.nod -= 0.1 * v; tilt = 0.03 * v; j.sway = 0.2 + v; j.nu += 0.12 * v;
      break;
    }
    case 'skid': crouch = 9; j.lean = -0.12; j.nod = 0.1; tilt = 0.38; j.nu = 1.3; j.fu = -1.5; j.sway = -0.4; break;
    case 'jump': case 'fall': {
      const d = Math.max(-1, Math.min(1, q.vy / 240)), up = clamp(-d), down = clamp(d), mid = 1 - up - down;
      crouch = 4 * up + 12 * mid + 1 * down; tilt = 0.3 * up - 0.14 * down;
      j.lean = 0.3 * up + 0.22 * mid + 0.05 * down; j.nod = -0.15 + 0.3 * down;
      j.nu = 1.9 * up + 1.3 * mid + 2.35 * down; j.ne = 0.35;
      j.fu = -0.9 * up - 1.3 * mid - 2.3 * down + Math.sin(t * 11) * 0.08; j.fe = -0.35;
      j.sway = 0.4 * r; j.rise = down; j.by = 9.5;
      break;
    }
    case 'land': { const k = 1 - smooth(q.k ?? 0); crouch = 15 * k; j.lean += 0.25 * k; j.by -= 3.5 * k; j.nu += 0.5 * k; j.fu -= 0.3 * k; break; }
    case 'act': {
      // Crouch, whole-body back flip with the board, open up again.
      const a = q.act, f = smooth(a / 1.25), tuck = Math.sin(Math.PI * clamp(a / 1.4));
      crouch = 17 * tuck; j.roll = -TAU * f; j.lean = 0.3 + 0.35 * tuck; j.nod = 0.3 * tuck;
      j.nu = 0.6 + 0.5 * tuck; j.ne = 0.6; j.fu = -1.2 + 1.2 * tuck; j.fe = -0.4 + 1.0 * tuck; j.sway = 0.8; tilt = 0.12 * tuck; j.by = 9.5;
      break;
    }
    case 'hit': j.lean = -0.4; j.nod = -0.4; crouch = 5; j.nu = 2.2 + Math.sin(t * 19) * 0.25; j.fu = -2.1 + Math.cos(t * 17) * 0.25; tilt = 0.45; j.sway = -0.5; break;
    case 'tumble': j.lean = 0.3; crouch = 8 + sq * 2; j.nu = 2.2 + Math.sin(t * 13) * 0.35; j.fu = -1.6 + Math.cos(t * 12) * 0.35; tilt = Math.sin(t * 6) * 0.25; j.sway = 0.4; j.rise = 0.5; break;
    case 'crouch': crouch = 17; j.lean = 0.5; j.nod = -0.3; j.nu = 0.75; break;
    case 'victory': {
      const p = Math.sin(t * 5.5);
      j.by = 12 + Math.abs(p) * 4; crouch = 2 + 4 * (1 - Math.abs(p)); j.lean = 0.02; j.nod = -0.15; tilt = p * 0.12;
      j.nu = 2.5 + p * 0.12; j.ne = 0.3; j.fu = -2.45 + p * 0.12; j.fe = -0.3;
      break;
    }
    case 'defeat': j.by = 6 + bob * 0.4; crouch = 15; j.lean = 0.62; j.nod = 0.45; j.nu = 0.15; j.ne = 0.15; j.fu = 0.1; j.fe = 0.1; tilt = -0.05; break;
    default: j.by = 9.5 + bob;
  }
  const c = Math.cos(tilt), n = Math.sin(tilt);
  j.ba = tilt;
  if (q.grounded) j.by += Math.abs(n) * 18;
  // Shoes ride the deck: front one flat-ish, back one up on its toes.
  const at = (x: number, y: number, near: boolean) => {
    const X = j.bx + x * c - y * n, Y = j.by + x * n + y * c;
    if (near) { j.nx = X; j.ny = Y; } else { j.fx = X; j.fy = Y; }
  };
  at(nx, 8.2, true); at(fx, 10.5, false);
  j.na = 0.28 - tilt; j.fa = 1.0 - tilt;
  j.hx = j.bx - 1.5 - 41 * n * 0.6 - crouch * 0.12; j.hy = j.by + 43 - 2.5 - crouch;
}

function nul(q: Pose, j: Joints, s: FigureState, t: number): void {
  const r = clamp(Math.abs(q.vx) / 146), bob = Math.sin(t * 1.9) * 1.8, w = Math.sin(t * 1.1);
  j.hy = 46 + bob; j.lean = 0; j.nod = 0;
  j.nu = 0.3 + w * 0.06; j.ne = 0.35; j.fu = -0.35 - w * 0.06; j.fe = 0.1; j.sway = 0.05 + w * 0.04;
  switch (s) {
    case 'run': case 'menuRun': {
      const v = s === 'menuRun' ? 1 : r;
      j.lean = 0.2 * v; j.nod = -0.2 * v; j.sway = v; j.nu = 0.3 + 0.4 * v + w * 0.05; j.ne = 0.35 + 0.25 * v; j.fu = -0.35 - 0.3 * v; j.fe = 0.1 + 0.2 * v;
      break;
    }
    case 'skid': j.lean = -0.22; j.nod = 0.15; j.sway = -0.6; j.nu = 1.2; j.fu = -0.9; break;
    case 'jump': j.hy = 45; j.lean = 0.12; j.nod = -0.16; j.nu = 0.55; j.ne = 0.3; j.fu = -0.45; j.fe = -0.1; j.sway = 0.35 + 0.5 * r; j.rise = -0.35; break;
    case 'fall': j.nu = 1.75; j.ne = 0.4; j.fu = -1.65; j.fe = -0.35; j.nod = 0.12; j.sway = 0.1 + 0.5 * r; j.rise = 0.75; break;
    case 'float': j.nu = 1.95 + w * 0.12; j.ne = 0.75; j.fu = -1.85 - w * 0.12; j.fe = -0.7; j.nod = w * 0.08; j.sway = 0.15 + 0.4 * r; j.rise = 1 + Math.sin(t * 7) * 0.08; break;
    case 'land': { const k = 1 - smooth(q.k ?? 0); j.hy -= 11 * k; j.nod = 0.25 * k; j.rise = 0.6 * k; j.nu += 0.6 * k; j.fu -= 0.6 * k; break; }
    case 'swim': j.nu = 1.9 + w * 0.3; j.ne = 0.5; j.fu = -1.8 + Math.sin(t * 5) * 0.2; j.fe = -0.5; j.rise = 0.6; break;
    case 'act': { const out = smooth(q.act - 1); j.lean = 0.35 * (1 - out); j.nod = -0.25 * (1 - out); j.sway = 1.15 - 0.6 * out; j.nu = 1.45 - 0.9 * out; j.ne = 0.1; j.fu = -0.9 + 0.4 * out; break; }
    case 'hit': j.lean = -0.4; j.nod = -0.45; j.nu = 1.9 + Math.sin(t * 19) * 0.25; j.fu = -1.9 + Math.cos(t * 18) * 0.25; j.sway = -0.5; j.rise = 0.4; break;
    case 'tumble': j.lean = 0.25; j.nod = Math.sin(t * 8) * 0.15; j.nu = 2.1 + Math.sin(t * 12) * 0.3; j.fu = -1.5 + Math.cos(t * 11) * 0.3; j.sway = 0.7; j.rise = 0.5; break;
    case 'crouch': j.hy = 34 + bob * 0.4; j.nod = 0.1; j.lean = 0.15; j.rise = 0.35; break;
    case 'victory': j.hy = 50 + bob * 1.4; j.nod = Math.sin(t * 5) * 0.16; j.nu = 2.35 + Math.sin(t * 5) * 0.14; j.ne = 0.35; j.fu = -2.3 + Math.sin(t * 5) * 0.14; j.fe = -0.3; j.rise = 0.45; break;
    case 'defeat': j.hy = 36 + bob * 0.4; j.lean = 0.2; j.nod = 0.55; j.nu = 0.12; j.ne = 0.1; j.fu = 0; j.fe = 0; j.rise = 0.2; break;
    default:
  }
}
