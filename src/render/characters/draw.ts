import type { Color, Pix } from '../pix.ts';
import type { CharId } from '../../sim/types.ts';
import { BUILD, Joints } from './joints.ts';
import { solve, stateOf, type Pose } from './poses.ts';
import { Sprite } from './raster.ts';

const SIZE = 448, MID = SIZE / 2, RIM = 0.66;
const spr = new Sprite(SIZE, SIZE);
const fx = new Sprite(SIZE, SIZE);
const own = new Joints();

// ---- figure space (reference pixels, x forward, y up from the ground) to sprite pixels
let K = 1, ax = 1, ay = 0, bx = 0, by = -1, tx = 0, ty = 0;
/** Body centre within the pixel, 0 either way when it sits on whole pixels. */
let tx0 = 0, ty0 = 0;
const SX = (x: number, y: number) => tx + x * ax + y * bx;
const SY = (x: number, y: number) => ty + x * ay + y * by;
/** `cx, cy` is the body centre in the target buffer. */
function aim(q: Pose, j: Joints, turn: number, cx: number, cy: number): void {
  K = q.scale * 0.5 * BUILD[q.char].size;
  // Standing on the ceiling mirrors the figure as well, or it would look the wrong way.
  const f = turn * (Math.cos(q.spin) < -0.001 ? -1 : 1), a = q.spin + j.roll * (f < 0 ? -1 : 1), c = Math.cos(a), s = Math.sin(a);
  ax = f * K * c; ay = f * K * s; bx = K * s; by = -K * c;
  tx0 = cx - MID; ty0 = cy - MID;
  tx = cx - 22 * q.scale * s; ty = cy + 22 * q.scale * c;
}

// ---- a bone frame: u forward, v along the bone
let ox = 0, oy = 0, fs = 0, fc = 1;
function frame(x: number, y: number, lean: number): void { ox = x; oy = y; fs = Math.sin(lean); fc = Math.cos(lean); way = 1; }
let way = 1;
const FX = (u: number, v: number) => ox + u * fc * way + v * fs;
const FY = (u: number, v: number) => oy - u * fs * way + v * fc;
/** A frame for a hanging bone at a limb angle: v runs down it and u still faces forwards. */
function down(x: number, y: number, a: number): void { ox = x; oy = y; fs = Math.sin(a); fc = -Math.cos(a); way = -1; }
function put(u: number, v: number): void { const x = FX(u, v), y = FY(u, v); spr.pt(SX(x, y), SY(x, y)); }
function shape(p: readonly number[], dark: Color, light: Color = dark, d = 0): void {
  for (let i = 0; i < p.length; i += 2) put(p[i], p[i + 1]);
  spr.fill(dark, light, d * K);
}
function bone(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, w0: number, w1: number, w2: number, dark: Color, light: Color = dark): void {
  spr.limb(SX(x0, y0), SY(x0, y0), SX(x1, y1), SY(x1, y1), SX(x2, y2), SY(x2, y2), w0 * K, w1 * K, w2 * K, dark, light);
}
const hand = (x: number, y: number, r: number, dark: Color, light: Color = dark) => spr.blob(SX(x, y), SY(x, y), Math.max(1, r * K), dark, light);

// ---- lights, laid over the finished figure like the halos in the reference
const LAMPS = 6;
const lamp = { n: 0, x: new Float64Array(LAMPS), y: new Float64Array(LAMPS), r: new Float64Array(LAMPS), a: new Float64Array(LAMPS), c: new Float64Array(LAMPS) };
function light(x: number, y: number, r: number, c: Color, a: number): void {
  const i = lamp.n;
  if (i >= LAMPS) return;
  lamp.n++; lamp.x[i] = SX(x, y); lamp.y[i] = SY(x, y); lamp.r[i] = r * K; lamp.a[i] = a; lamp.c[i] = c;
}

/** Joint positions worked out from the angles. */
const S = { nx: 0, ny: 0, shx: 0, shy: 0, ex: 0, ey: 0, hx: 0, hy: 0, fex: 0, fey: 0, fhx: 0, fhy: 0 };
function skeleton(ch: CharId, j: Joints): void {
  const b = BUILD[ch], s = Math.sin(j.lean), c = Math.cos(j.lean);
  S.nx = j.hx + b.torso * s; S.ny = j.hy + b.torso * c;
  S.shx = j.hx + b.sx * c + b.sy * s; S.shy = j.hy - b.sx * s + b.sy * c;
  S.ex = S.shx + Math.sin(j.nu) * b.upper; S.ey = S.shy - Math.cos(j.nu) * b.upper;
  S.hx = S.ex + Math.sin(j.nu + j.ne) * b.fore; S.hy = S.ey - Math.cos(j.nu + j.ne) * b.fore;
  S.fex = S.shx + 1 + Math.sin(j.fu) * b.upperF; S.fey = S.shy - Math.cos(j.fu) * b.upperF;
  S.fhx = S.fex + Math.sin(j.fu + j.fe) * b.foreF; S.fhy = S.fey - Math.cos(j.fu + j.fe) * b.foreF;
}
/** Two-bone leg with the knee forwards. Leaves the ankle in legX, legY for the shoe. */
let legX = 0, legY = 0;
function leg(b: { thigh: number; shin: number }, hx: number, hy: number, gx: number, gy: number, w0: number, w1: number, w2: number, dark: Color, lit: Color = dark): void {
  let dx = gx - hx, dy = gy - hy, d = Math.hypot(dx, dy) || 1;
  const max = (b.thigh + b.shin) * 0.998, min = Math.abs(b.thigh - b.shin) + 5;
  const r = d > max ? max / d : d < min ? min / d : 1;
  dx *= r; dy *= r; d *= r;
  const m = (b.thigh * b.thigh - b.shin * b.shin + d * d) / (2 * d), h = Math.sqrt(Math.max(0, b.thigh * b.thigh - m * m));
  legX = hx + dx; legY = hy + dy;
  bone(hx, hy, hx + (dx * m - dy * h) / d, hy + (dy * m + dx * h) / d, legX, legY, w0, w1, w2, dark, lit);
}
const SHOE = [-3, 3, 2.8, 3, 5, -0.5, 10, -3, 10, -5, -3.4, -5];
const BOOT = [-3.6, 3, 3.4, 3, 5, 0, 10.5, -1.6, 10.5, -5, -4, -5];
const TRAINER = [-3.2, 3.4, 3.2, 3.4, 5.5, 1, 10.5, -2.6, 9.8, -5.2, -3.4, -4.8];
function shoe(p: readonly number[], pitch: number, dark: Color, lit: Color = dark): void { frame(legX, legY, pitch); shape(p, dark, lit, 3); }

// ================================================================ Vex
const V_TORSO = [-5, -2, -6.2, 9, -7.8, 19, -5.5, 25, -1, 27.5, 3.8, 26, 6, 15, 5, 3, 4.2, -2];
const V_HOOD = [-5, 19, -2, 20.4, 2, 20.4, 5.4, 18, 7, 15, 7, 9, 5.5, 3, -7, 2.5, -8, 6, -8, 14];
const V_FACE = [0.8, 15.4, 6.2, 15.4, 7, 13, 6.6, 6, 5, 3.6, 2, 5.5, 0.8, 8.5];
const V_VISOR = [1.8, 13.4, 7.8, 13.4, 7.8, 10.8, 4, 10.8, 4, 11.6, 1.8, 11.6];
const V_WRAP = [-8.4, 4.4, 5, 4.4, 8, 1.4, 6, -1.8, 4, -3, -3, -2, -8, -1.8];
export const SCARF_NODES = 9;
/** Where the scarf leaves the neck, and the length of one band, in figure units. */
const SCARF_U = -7, SCARF_V = 1.4, BAND = 6.2;

function scarf(q: Pose, j: Joints): void {
  const l = q.live, live = l?.scarf, n = SCARF_NODES;
  if (l && live) {
    const dx = MID + tx0 - l.x, dy = MID + ty0 - l.y;
    for (let i = 0; i < n; i++) { ribX[i] = live[i * 2] + dx; ribY[i] = live[i * 2 + 1] + dy; }
  }
  else {
    // No memory to swing from, so fake the lag with a travelling wave.
    const v = Math.min(1, Math.abs(j.sway)), t = q.t;
    let px = FX(SCARF_U, SCARF_V), py = FY(SCARF_U, SCARF_V);
    for (let i = 0; i < n; i++) {
      ribX[i] = SX(px, py); ribY[i] = SY(px, py);
      const a = -0.72 * (1 - v) * (1 - v) + j.rise * 0.7 + Math.sin(t * (4 + 5 * v) - i * 0.85) * (0.1 + 0.02 * i);
      px -= Math.cos(a) * BAND; py += Math.sin(a) * BAND;
    }
  }
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = ribX[b] - ribX[a], dy = ribY[b] - ribY[a], l = Math.hypot(dx, dy) || 1;
    const w = (3.3 - 2 * (i / (n - 1))) * K;
    ribN[i] = (-dy / l) * w; ribM[i] = (dx / l) * w;
  }
  for (let i = n - 2; i >= 0; i--) {
    const e = i + 1;
    spr.pt(ribX[i] + ribN[i], ribY[i] + ribM[i]); spr.pt(ribX[e] + ribN[e], ribY[e] + ribM[e]);
    spr.pt(ribX[e] - ribN[e], ribY[e] - ribM[e]); spr.pt(ribX[i] - ribN[i], ribY[i] - ribM[i]);
    spr.fill(i & 1 ? 0xe04838 : 0xa82c34);
  }
}
const ribX = new Float64Array(SCARF_NODES), ribY = new Float64Array(SCARF_NODES), ribN = new Float64Array(SCARF_NODES), ribM = new Float64Array(SCARF_NODES);

function vex(q: Pose, j: Joints): void {
  const b = BUILD.vex;
  bone(S.shx + 1, S.shy, S.fex, S.fey, S.fhx, S.fhy, 6, 5, 4, 0x28304c);
  hand(S.fhx, S.fhy, 2.7, 0xc88d65);
  leg(b, j.hx - 0.5, j.hy, j.fx, j.fy, 8.6, 6.8, 4.6, 0x1a1e30); shoe(SHOE, j.fa, 0x141624);
  frame(S.nx, S.ny, j.lean + j.nod); scarf(q, j);
  // Coat skirt: a short front hem and one long tail that swings.
  frame(j.hx, j.hy, j.lean * 0.6);
  const a = 0.3 + 0.85 * j.sway + 0.9 * Math.max(0, j.rise), l = 15 + 8 * Math.min(1, Math.abs(j.sway) + Math.max(0, j.rise)), s = Math.sin(a), c = Math.cos(a);
  put(-5.5, 5); put(4.5, 3); put(4.2, -7); put(-0.5 - 1.5 * j.sway, -11.5); put(-6 - s * 8, -5 - c * 8);
  put(-4.5 - s * l + c, 1 - c * l - s); put(-4.5 - s * l - c, 1 - c * l + s);
  spr.fill(0x28304c);
  leg(b, j.hx + 0.5, j.hy, j.nx, j.ny, 9, 7, 4.8, 0x1a1e30, 0x28304c); shoe(SHOE, j.na, 0x141624);
  frame(j.hx, j.hy, j.lean); shape(V_TORSO, 0x28304c, 0x3c4a6c, 6);
  put(-5.4, 1.6); put(-4.2, 1.6); put(-4.2, -1.6); put(-5.4, -1.6); spr.fill(0x48d0c8);
  frame(S.nx, S.ny, j.lean + j.nod);
  shape(V_HOOD, 0x2b3d58, 0x436485, 5.5); shape(V_FACE, 0x152f3c); shape(V_VISOR, 0x6cffff);
  light(FX(7, 12), FY(7, 12), 15, 0xb8f4ff, 0.11);
  shape(V_WRAP, 0xe04838);
  if (j.blade > 0.02) {
    const f = j.nu + j.ne + j.bladeA, bl = 32 * j.blade, ux = Math.sin(f), uy = -Math.cos(f);
    bone(S.hx - ux * 3, S.hy - uy * 3, S.hx + ux * bl * 0.5, S.hy + uy * bl * 0.5, S.hx + ux * bl, S.hy + uy * bl, 2.6, 2.4, 1.6, 0x9fdcf0, 0xf2ffff);
    light(S.hx + ux * bl * 0.55, S.hy + uy * bl * 0.55, 15, 0xc8f4ff, 0.12 * j.blade);
  }
  bone(S.shx, S.shy, S.ex, S.ey, S.hx, S.hy, 6.4, 5.4, 4, 0x28304c, 0x3c4a6c);
  hand(S.hx, S.hy, 2.8, 0xc88d65);
}

/** The path of the blade: a flat two-tone crescent that chases its own tail. */
function arc(j: Joints, act: number): void {
  const head = j.nu + j.ne + j.bladeA, tail = Math.min(5.1, head + 2.7 * (1 - Math.max(0, act - 0.7) / 0.75));
  if (act < 0.06 || act > 1.45 || tail <= head + 0.05) return;
  for (let pass = 0; pass < 2; pass++) {
    const R = 53, n = 9, thick = pass ? 5 : 17;
    for (let i = 0; i <= n; i++) { const a = tail + ((head - tail) * i) / n; fx.pt(SX(S.shx + Math.sin(a) * R, S.shy - Math.cos(a) * R), SY(S.shx + Math.sin(a) * R, S.shy - Math.cos(a) * R)); }
    for (let i = n - 1; i > 0; i--) { const a = tail + ((head - tail) * i) / n, r = R - (thick * i) / n; fx.pt(SX(S.shx + Math.sin(a) * r, S.shy - Math.cos(a) * r), SY(S.shx + Math.sin(a) * r, S.shy - Math.cos(a) * r)); }
    fx.fill(pass ? 0xeaffff : 0x5fd8ec);
  }
}

// ================================================================ Brick
const B_VEST = [-6, -2, -8, 20, -3, 26, 5, 26, 10, 22, 11, 10, 8.5, -2];
const B_BACK = [-7.5, -8, -11, 6, -12.4, 19, -9.5, 24.5, -3, 27.5, -3.6, 16, -3, 4, -2.5, -7];
const B_FRONT = [3.5, 27, 8, 26, 11.5, 21, 12.4, 11, 10.4, 1, 7, -1, 8, 11, 6, 20];
const B_NECK = [-4.4, -4, -4.4, 7, 3.4, 7, 3.4, -3];
const B_FACE = [-4.6, 2, -4.6, 9.4, 6, 9.4, 6.4, 4, 5.4, 0.8, 0, 0.8];
const B_BEARD = [0.6, 3.6, 5.6, 3.6, 5.6, 1.4, 0.6, 1.4];
const B_VISOR = [1.6, 7.8, 6.6, 7.8, 6.6, 4.8, 1.6, 4.8];
const B_CAP = [-6.6, 8.6, -5.6, 10, -5.4, 13, -3, 15, 3, 15, 5.8, 13.4, 6.2, 9.8, 7.4, 8.6];
const B_GAUNT = [-5.8, 9, -7.6, 14, -7.6, 26, -4.4, 30, 5, 30, 7.4, 26, 7.4, 13, 5, 9];
const B_LAMP = [0.4, 16.5, 0.4, 23.5, 3.8, 23.5, 3.8, 16.5];

function brick(j: Joints): void {
  const b = BUILD.brick;
  bone(S.shx + 5, S.shy, S.fex + 4, S.fey, S.fhx + 4, S.fhy, 8.6, 7.6, 6.4, 0x9c4c20); hand(S.fhx + 4, S.fhy, 3.9, 0x9a6346);
  leg(b, j.hx + 0.5, j.hy, j.fx, j.fy, 12.6, 10, 7.6, 0x302f2e); shoe(BOOT, j.fa, 0x1c1818);
  frame(j.hx, j.hy, j.lean);
  shape(B_VEST, 0x282e38, 0x3b434f, 9); shape(B_FRONT, 0xb85f26, 0xd87830, 2);
  leg(b, j.hx, j.hy, j.nx, j.ny, 13.2, 10.4, 8, 0x302f2e, 0x4a4a44); shoe(BOOT, j.na, 0x1c1818);
  frame(j.hx, j.hy, j.lean); shape(B_BACK, 0x9c4c20);
  frame(S.nx, S.ny, j.lean + j.nod);
  shape(B_NECK, 0x7a4c32); shape(B_FACE, 0x7a4c32, 0xb47448, 5); shape(B_BEARD, 0x5c3420); shape(B_CAP, 0x3b434f, 0x545a5c, 5.5); shape(B_VISOR, 0xffe048);
  light(FX(6, 6.3), FY(6, 6.3), 13, 0xffcf78, 0.16);
  // Machine arm: orange sleeve, steel forearm, gauntlet with its lamp.
  const f = j.nu + j.ne, s = Math.sin(f), c = Math.cos(f);
  const mx = S.ex + s * 14, my = S.ey - c * 14;
  bone(S.shx, S.shy + 2, S.ex, S.ey, S.ex + s * 3, S.ey - c * 3, 12, 10.6, 9, 0x9c4c20, 0xd87830);
  bone(S.ex - s * 3, S.ey + c * 3, S.ex + s * 5, S.ey - c * 5, mx, my, 9.6, 10.4, 9, 0x525c6c, 0x818a99);
  down(S.ex, S.ey, f);
  shape(B_GAUNT, 0x6b6f7a, 0xb4b3bb, 6); shape(B_LAMP, 0xff9939);
  light(FX(2, 20), FY(2, 20), 16, 0xffc888, 0.13);
}

// ================================================================ Zip
const Z_JACKET = [-3, -1.5, -4.2, 15, -4, 21, -1, 24.4, 3, 24.4, 5.4, 22, 5.8, 12, 6.4, 2, 5, -1.5];
const Z_EDGE = [-1.6, 1, -0.8, 20, 1, 24, 4, 24, 5.6, 21.5, 5.8, 13, 6.4, 2, 5, 1];
const Z_SHIRT = [1.4, 20, 4.2, 17.6, 4.8, 8, 4.4, 1, 0.6, 1];
const Z_NECK = [-2.6, -3, -2.6, 6, 2.4, 6, 2.4, -1.5];
const Z_FACE = [-1.6, 4.8, -4, 8, -4, 16, 6, 16, 6.8, 13, 6.4, 8.5, 4.2, 4.8];
const Z_SHADES = [-1, 14.2, 7.6, 14.2, 7.6, 10.4, -1, 10.4];
const Z_LENS = [3, 13.2, 8, 13.2, 7.6, 10.2, 3, 10.2];

function zip(q: Pose, j: Joints): void {
  const b = BUILD.zip, puff = Math.max(-1, Math.min(1.2, j.sway));
  bone(S.shx - 1, S.shy, S.fex - 2, S.fey, S.fhx - 2, S.fhy, 5.8, 4.8, 3.8, 0xb88020); hand(S.fhx - 2, S.fhy, 3, 0xe8b088);
  leg(b, j.hx - 0.5, j.hy, j.fx, j.fy, 9, 7.2, 5, 0x3a2e64); shoe(TRAINER, j.fa, 0xe8e0d0);
  leg(b, j.hx + 0.8, j.hy, j.nx, j.ny, 9.8, 7.4, 5.2, 0x3a2e64, 0x5a4890); shoe(TRAINER, j.na, 0xe8e0d0);
  frame(j.hx, j.hy, j.lean);
  shape(Z_JACKET, 0xb88020); shape(Z_EDGE, 0xf0c040); shape(Z_SHIRT, 0xe8e0d0);
  frame(S.nx, S.ny, j.lean + j.nod);
  shape(Z_NECK, 0xb77f5c); shape(Z_FACE, 0xb77f5c, 0xe8b088, 3.4);
  shape(Z_SHADES, 0x282438); shape(Z_LENS, 0xff9939);
  // Hair: a dark back clump and three bright spikes, all combed by the wind.
  const w = puff * 2.4, u = Math.sin(q.t * 9) * 0.5 * puff - j.rise * 0.5, lift = j.rise * 4;
  put(-2.5, 21); put(-6 - w * 0.6, 21.5 + u + lift * 0.5); put(-9.5 - w, 22 + lift - puff * 1.5); put(-7.6, 18); put(-9 - w * 0.7, 15 + lift); put(-5.6, 12.6); put(-4, 8); put(-2, 14);
  spr.fill(0x2c9858);
  put(-3.4, 15.4); put(-3.6, 22.5); put(-1.6 - w, 27.5 + u + lift); put(2.6, 22); put(5.8 - w, 25.4 - u + lift); put(6.8, 21); put(6.8, 15.4);
  spr.fill(0x50d878);
  bone(S.shx, S.shy, S.ex, S.ey, S.hx, S.hy, 6.2, 5, 4, 0xb88020, 0xf0c040); hand(S.hx, S.hy, 3, 0xe8b088);
  frame(j.bx, j.by, -j.ba);
  shape(Z_TAIL, 0xc8f0f0); shape(Z_NOSE, 0xc8f0f0); shape(Z_DECK, 0x3ee0e9); shape(Z_GRIP, 0xccfefe);
  light(FX(-13, -8), FY(-13, -8), 15, 0x3fc8e0, 0.13); light(FX(13, -8), FY(13, -8), 15, 0x3fc8e0, 0.13);
}
const Z_DECK = [-23, 2, 23, 2, 21, -2.4, -20, -2.4];
const Z_GRIP = [-23, 2.4, 23, 2.4, 23, 0.6, -22.4, 0.6];
const Z_TAIL = [-29, 6.4, -28, 3.2, -21, -1.4, -19.5, 2, -23, 3];
const Z_NOSE = [31, 9, 31.4, 6.2, 23, -2.2, 20, -1.6, 20.6, 2.2, 23.6, 3.2];

// ================================================================ Null
const N_SIDE = [-10, 20, -2.6, 20, -2.6, 2, -9, 2];
const N_BACK = [-10, 20, -7.4, 20, -7, 2, -9, 2];
const N_FRONT = [-3, 20, 11, 20, 11, 2, -3, 2];
const N_BEZEL = [-2, 17, 11, 17, 11, 5, -2, 5];
const N_SCREEN = [-0.8, 16, 10.2, 16, 10.2, 6, 0.2, 6];
const N_COLLAR_A = [-5.4, -3.4, -3.4, 2.4, 0.6, 2.4, -1, -3];
const N_COLLAR_B = [2.4, 2.4, 7.6, -2.6, 3.6, -1.6, 1, 1];
// Hem, front to back: x hanging, x streaming, y.
const HEM = [4.5, 5, -49, -2.5, -8, -62, -4.5, -13, -56, -12, -28, -68, -13, -33, -53, -19, -43, -59];

function nul(q: Pose, j: Joints, state: string): void {
  const lit = ax >= 0, t = q.t;
  frame(S.nx, S.ny, j.lean * 0.5);
  bone(S.shx - 3, S.shy + 1, S.fex - 4, S.fey, S.fhx - 4, S.fhy, 6, 5.4, 5, 0x30265c); hand(S.fhx - 4, S.fhy, 2.9, 0xd7d1df);
  // One dark coat, then its front panel in the lighter tone.
  const sw = j.sway, rise = Math.max(-0.4, j.rise), wob = 0.7 + Math.abs(sw) * 1.4;
  const hem = (i: number) => {
    const y = HEM[i * 3 + 2] * (1 - 0.13 * rise) + Math.max(0, sw - 0.4) * i, f = Math.sin(t * 5 - i * 1.1) * wob * (0.4 + i * 0.25);
    const spread = i < 2 ? rise * 5 : -rise * i * 1.6;
    put(HEM[i * 3] + (HEM[i * 3 + 1] - HEM[i * 3]) * sw + f + spread, y + f * 0.4);
  };
  const back = (y: number, w: number) => put(-7.4 - w * 0.12 - sw * w * w * 0.0085 - Math.max(0, rise) * w * 0.05 - w * 0.07, y);
  put(-7, -2); put(0, 1); put(4.4, -2); put(5.4, -14);
  for (let i = 0; i < 6; i++) hem(i);
  back(-40, 40); back(-20, 20);
  spr.fill(0x30265c);
  put(-0.8, -3); put(3, 0.6); put(4.4, -2); put(5.4, -14); hem(0); hem(1); hem(2);
  put(-5 - 14 * sw, -48); put(-3.6 - 5 * sw, -28); put(-2, -12);
  spr.fill(0x4a3c84);
  shape(N_COLLAR_A, 0xe8b544); shape(N_COLLAR_B, 0xf0c25a);
  frame(S.nx, S.ny, j.lean + j.nod);
  const tw = Math.sin(t * 6) * 0.4 + sw * 1.5;
  wire(-2.6, 19.5, -7.6 - tw, 29); wire(1.2, 19.5, 5.4 - tw, 30);
  // The side of the set is the shaded one only while it faces away from the light.
  shape(N_SIDE, lit ? 0x5f5642 : 0x7a6a4c); shape(N_BACK, lit ? 0x4e4030 : 0x94845e);
  shape(N_FRONT, lit ? 0x8c7a56 : 0x6c5f46); shape(N_BEZEL, 0x232a38);
  const off = state === 'defeat', bad = q.glitched === true;
  shape(N_SCREEN, bad ? 0xc850b0 : off ? 0x35706c : 0x64c2b0);
  const face = bad ? 0xff86ff : off ? 0x74b4a8 : 0xc4fff2;
  if (state === 'hit') { eye(2, 13.4, 2.6, 1.4, face); eye(3, 11.8, 2.6, 1.4, face); eye(7, 11.8, 2.6, 1.4, face); eye(6, 13.4, 2.6, 1.4, face); }
  else if (off || (t % 3.7) < 0.12) { eye(1.8, 11, 3, 1.2, face); eye(6.6, 11, 3, 1.2, face); }
  else if (state === 'victory') { eye(1.8, 11.6, 1.4, 2, face); eye(2.8, 13.2, 1.4, 2, face); eye(3.8, 11.6, 1.4, 2, face); eye(6.4, 11.6, 1.4, 2, face); eye(7.4, 13.2, 1.4, 2, face); eye(8.4, 11.6, 1.4, 2, face); }
  else { eye(2, 14, 2.1, 4.2, face); eye(6.9, 14, 2.1, 4.2, face); }
  light(FX(5, 11), FY(5, 11), 21, bad ? 0xff70e0 : 0x70d8e8, off ? 0.05 : 0.1);
  bone(S.shx, S.shy, S.ex, S.ey, S.hx, S.hy, 6.4, 5.6, 5.2, 0x30265c, 0x4a3c84); hand(S.hx, S.hy, 3, 0xd7d1df);
}
function wire(u0: number, v0: number, u1: number, v1: number): void {
  const x0 = FX(u0, v0), y0 = FY(u0, v0), x1 = FX(u1, v1), y1 = FY(u1, v1);
  bone(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2, x1, y1, 1.7, 1.7, 1.7, 0xc9c4cf);
}
function eye(u: number, v: number, w: number, h: number, c: Color): void { put(u, v); put(u + w, v); put(u + w, v - h); put(u, v - h); spr.fill(c); }

// ================================================================ public
const jointsOf = (q: Pose): Joints => { if (q.live) return q.live.j; solve(q, own); return own; };

/** Draw a figure with its body centre at world x,y (the body is 44px tall at scale 1, feet at y + 22 * scale). */
export function drawCharacter(dst: Pix, q: Pose, x: number, y: number, rim: Color, alpha = 1): void {
  const j = jointsOf(q), wx = x - dst.ox, wy = y - dst.oy, ix = Math.round(wx), iy = Math.round(wy), state = stateOf(q);
  // Whole pixels go to the stamp and the rest into the shapes, so a planted foot stays on its pixel.
  aim(q, j, q.live ? q.live.turn : q.facing, MID + wx - ix, MID + wy - iy);
  spr.clear(); lamp.n = 0;
  skeleton(q.char, j);
  if (q.char === 'vex') vex(q, j); else if (q.char === 'brick') brick(j); else if (q.char === 'zip') zip(q, j); else nul(q, j, state);
  spr.rim(rim, RIM);
  if (q.char === 'vex' && q.act >= 0) { fx.clear(); arc(j, q.act); fx.stamp(dst, ix - MID, iy - MID, alpha * 0.8); }
  let gone = 0;
  const cell = Math.max(1, Math.round(q.scale * 2)), blink = q.char === 'null' && state === 'act';
  if (blink) gone = Math.max(0, 1 - q.act / 1.1);
  if (blink && q.live && q.live.ghost < 1) {
    const gx = Math.round(q.live.ghostX - dst.ox), gy = Math.round(q.live.ghostY - dst.oy);
    spr.stamp(dst, gx - MID, gy - MID, alpha * 0.9, 0.12 + q.live.ghost * 0.88, cell, Infinity, 0x74d6d2);
  }
  halos(dst, q, ix, iy, alpha * (1 - gone), false);
  spr.stamp(dst, ix - MID, iy - MID, alpha, gone, cell, q.water === undefined ? Infinity : Math.round(q.water - dst.oy));
  halos(dst, q, ix, iy, alpha * (1 - gone), true);
}
/** Halos go down behind the figure at full strength, then once more, small and faint, to light the figure itself. */
function halos(dst: Pix, q: Pose, ix: number, iy: number, alpha: number, over: boolean): void {
  for (let i = 0; i < lamp.n; i++) {
    const ly = lamp.y[i] - MID + iy + dst.oy, lx = lamp.x[i] - MID + ix + dst.ox;
    if (q.water !== undefined && ly > q.water) continue;
    if (over) dst.disc(lx, ly, lamp.r[i] * 0.62, lamp.c[i], lamp.a[i] * alpha * 0.8);
    else dst.glow(lx, ly, lamp.r[i], lamp.c[i], lamp.a[i] * alpha);
  }
}

/** The same figure as one flat colour in broken stripes: an echo left hanging in the air. */
export function drawEcho(dst: Pix, q: Pose, x: number, y: number, color: Color, alpha = 0.85): void {
  const j = jointsOf(q), ix = Math.round(x - dst.ox), iy = Math.round(y - dst.oy);
  aim(q, j, q.facing, MID, MID);
  spr.clear(); lamp.n = 0; skeleton(q.char, j);
  if (q.char === 'vex') vex(q, j); else if (q.char === 'brick') brick(j); else if (q.char === 'zip') zip(q, j); else nul(q, j, 'idle');
  spr.stripes(Math.floor(q.t * 8));
  spr.stamp(dst, ix - MID, iy - MID, alpha, 0, 1, Infinity, color);
}

/** World position of a hand's palm. */
export function handPosition(q: Pose, x: number, y: number, side: 'near' | 'far' = 'near'): { x: number; y: number } {
  const j = jointsOf(q);
  aim(q, j, q.live ? q.live.turn : q.facing, x, y); skeleton(q.char, j);
  const far = side === 'far', hx = far ? S.fhx : S.hx, hy = far ? S.fhy : S.hy;
  return { x: SX(hx, hy), y: SY(hx, hy) };
}
/**
 * World centre for the n-th carried core so that it rests on the raised hand or hands.
 * `half` is the core's half height; more cores stack away from the ground.
 */
export function carryPoint(q: Pose, x: number, y: number, n = 0, half = 8): { x: number; y: number } {
  const j = jointsOf(q);
  aim(q, j, q.live ? q.live.turn : q.facing, x, y); skeleton(q.char, j);
  const two = q.char !== 'brick' && q.carrying > 1, hx = two ? (S.hx + S.fhx) / 2 : S.hx, hy = (two ? Math.max(S.hy, S.fhy) : S.hy) + (q.char === 'brick' ? 1 : 0);
  const l = Math.hypot(bx, by) || 1, up = half * 0.8 + n * half * 1.5;
  return { x: SX(hx, hy) + (bx / l) * up, y: SY(hx, hy) + (by / l) * up };
}
/** Where the scarf is tied on, and its band length, in world pixels: the animator's anchor. */
export function scarfAnchor(q: Pose, j: Joints, turn: number, x: number, y: number, out: { x: number; y: number; len: number }): void {
  aim(q, j, turn, x, y); skeleton('vex', j); frame(S.nx, S.ny, j.lean + j.nod);
  const u = FX(SCARF_U, SCARF_V), v = FY(SCARF_U, SCARF_V);
  out.x = SX(u, v); out.y = SY(u, v); out.len = BAND * K;
}
