import { WORLD_H, WORLD_W, type Solid } from '../../sim/types.ts';
import { CRACK_SECONDS } from '../../sim/crash.ts';
import type { World } from '../../sim/world.ts';
import { GLITCH, GLITCH_LIGHT } from '../palette.ts';
import type { Scene } from '../scene.ts';
import { Pix, mix, type Color, type Pt } from '../pix.ts';
import { MELT, bands, lay, layer, rnd, surface } from './terrain.ts';

/** Seconds for the failing sky to take over. */
const TAKEOVER = 2.4;
const STRIP = 9;
const MOON = { x: 452, y: 122, r: 74 };

/** The failing world in one level's own tint. */
export interface CrashLook { sky: () => Pix; body: Color; face: Color; edge: Color; city: Color; cityFace: Color; cityEdge: Color; tint: Color; pale: Color; cities: Pix[]; }

/** Work out a level's tint from what its backdrop looks like, so any place gets a crash that remembers it. */
export function crashLook(scene: Scene, w: World): CrashLook {
  const p = new Pix(WORLD_W, WORLD_H);
  scene.backdrop(p, w, 0, false);
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < p.data.length; i += 97, n++) { const v = p.data[i]; r += v & 255; g += (v >> 8) & 255; b += (v >> 16) & 255; }
  const top = Math.max(r, g, b, 1), k = (c: number, to: number) => Math.round((c / top) * to);
  const tone = (to: number) => (k(r, to) << 16) | (k(g, to) << 8) | k(b, to);
  const tint = tone(150), pale = tone(240);
  const look: CrashLook = {
    tint, pale, cities: [],
    body: mix(0x140628, tint, 0.13), face: mix(0x28103c, tint, 0.2), edge: mix(0xff90a0, pale, 0.38),
    city: mix(0x4c1060, tint, 0.16), cityFace: mix(0x641c70, tint, 0.18), cityEdge: mix(0xb03480, pale, 0.2),
    sky: layer((q) => {
      bands(q, ([[0, 0x08041c], [30, 0x140830], [80, 0x280c48], [132, 0x4c1464], [184, 0x841c74], [236, 0xc83480], [286, 0xff7088]] as const).map(([y, c]) => [y, mix(c, tint, 0.09)] as const));
      for (let i = 0; i < 90; i++) q.px(rnd(i) * WORLD_W, 4 + rnd(i * 3) ** 1.4 * 150, i % 5 ? 0xd0b0e0 : 0xffffff);
    }),
  };
  for (let i = 0; i < 7; i++) {
    const w = cityWidth(i), pic = new Pix(Math.ceil(w) + 2, Math.ceil(54 + w * 0.7));
    pic.oy = -52; city(pic, look, 0, 0, w, i); look.cities.push(pic.seal());
  }
  return look;
}
const cityWidth = (i: number) => (i % 2 ? 92 + rnd(i) * 26 : 58 + rnd(i) * 16);

/** Backdrop of the failing world. `amount` 0..1 is how far it has replaced whatever is already drawn. */
export function drawFailingSky(p: Pix, look: CrashLook, t: number, amount: number, age: number, reduceFlashing: boolean): void {
  if (amount <= 0) return;
  if (amount >= 1) { sky(p, look, t, age, reduceFlashing); return; }
  scratch ??= new Pix(WORLD_W, WORLD_H);
  sky(scratch, look, t, age, true);
  // The old world is pulled away in strips, from both sides.
  for (let i = 0, y = 0; y < WORLD_H; i++, y += STRIP) {
    const q = Math.min(1, Math.max(0, (amount - rnd(i * 3.7) * 0.55) / 0.45));
    if (q <= 0) continue;
    const wide = Math.round(q * q * WORLD_W), x = i % 2 ? WORLD_W - wide : 0;
    p.clipRect(x, y, wide, STRIP);
    for (let j = y; j < Math.min(WORLD_H, y + STRIP); j++) p.copyRow(scratch, j, 0, j);
    p.noClip();
    if (q < 1) { p.rect(i % 2 ? x - 2 : x + wide, y, 2, STRIP, GLITCH); if (i % 3 === 0) p.rect(i % 2 ? x - 40 : x + wide, y + (i % STRIP), 40, 1, GLITCH_LIGHT); }
  }
}
let scratch: Pix | null = null;

function sky(p: Pix, look: CrashLook, t: number, age: number, calmLight: boolean): void {
  lay(p, look.sky());
  moon(p, look, Math.min(1, age / 45));
  for (let i = 0; i < 7; i++) {
    const near = i % 2, span = WORLD_W + 160;
    const x = ((((i * 118 + 78 + rnd(i * 3) * 50 - age * (near ? 7 : 4)) % span) + span) % span) - 130, y = (near ? 92 : 152) + rnd(i * 7) * 46 + Math.sin(t * 0.4 + i) * 4;
    if (x < WORLD_W) p.blit(look.cities[i], x, y - 52);
  }
  // Rubble turning in the air, some of it still the colour of the place it came from.
  for (let i = 0; i < 26; i++) {
    const s = 2 + rnd(i) * 3.4, x = (rnd(i * 5) * WORLD_W + t * (rnd(i) - 0.5) * 9 + WORLD_W * 9) % WORLD_W, y = WORLD_H - ((rnd(i * 9) * WORLD_H + t * (4 + rnd(i * 2) * 9)) % WORLD_H), a = t * (rnd(i * 4) - 0.5) * 2 + i;
    const cs = Math.cos(a) * s, sn = Math.sin(a) * s;
    p.poly([[x + cs, y + sn], [x - sn, y + cs], [x - cs, y - sn], [x + sn, y - cs]], i % 4 === 0 ? look.tint : i % 3 ? 0x280c48 : 0x982080);
  }
  if (!calmLight) lightning(p, t);
}

function moon(p: Pix, look: CrashLook, open: number): void {
  const { x, y, r } = MOON, gap = 9 + open * 15, slip = Math.round(open * 9);
  const zig = [-14, 2, 10, -6, -16, 4, 14, 20], lit = mix(0xffd0b0, look.pale, 0.12), side = mix(0xffb0a0, look.pale, 0.1);
  const crack = (j: number) => { const f = ((j + r) / (2 * r)) * (zig.length - 1), i = Math.min(zig.length - 2, Math.max(0, Math.floor(f))); return zig[i] + (zig[i + 1] - zig[i]) * (f - i) + 12; };
  for (let j = -r; j < r; j++) {
    const a = Math.round(Math.sqrt(r * r - j * j)), c = crack(j), k = (j + 8) * (j + 8), q = k < 72 * 72 ? Math.round(Math.sqrt(72 * 72 - k)) - 18 : -a;
    const row = (from: number, to: number, dx: number, dy: number) => {
      if (to <= from) return;
      const m = Math.max(from, Math.min(to, q));
      p.rect(x + from + dx, y + j + dy, m - from, 1, lit); p.rect(x + m + dx, y + j + dy, to - m, 1, side);
    };
    row(-a, Math.min(a, Math.round(c - gap / 2)), -Math.round(open * 3), 0);
    row(Math.max(-a, Math.round(c + gap / 2)), a, Math.round(open * 5), slip);
  }
  // Splinters loose in the gap.
  for (let i = 0; i < 6; i++) { const j = -r * 0.8 + i * r * 0.3, c = crack(j), s = 1.5 + rnd(i) * 3 * open + 1; p.poly([[x + c - s, y + j], [x + c + 1, y + j - s * 1.6], [x + c + s, y + j + s]], i % 2 ? lit : side); }
}

function city(p: Pix, look: CrashLook, x: number, y: number, w: number, i: number): void {
  for (let k = 0, bx = x + 6; bx < x + w - 14; k++, bx += 17 + rnd(i + k) * 5) { const h = 14 + rnd(i * 5 + k * 3) * 36; p.rect(bx, y - h, 13, h, k % 2 ? look.city : mix(look.city, look.cityFace, 0.4)); }
  const base = rough(x, y, w, w * 0.62, i * 31 + 7, 0.1);
  p.poly(base.all, look.city); p.poly(base.right, look.cityFace); p.rect(x, y, w, 2, look.cityEdge);
}

function lightning(p: Pix, t: number): void {
  const n = Math.floor(t / 4.6), into = t - n * 4.6 - rnd(n) * 3;
  if (into < 0 || into > 0.34) return;
  let x = 40 + rnd(n * 5) * 560, y = 0;
  const end = 150 + rnd(n * 3) * 110;
  for (let i = 0; y < end; i++) {
    const nx = x + (rnd(n * 7 + i) - 0.5) * 46, ny = y + 12 + rnd(n + i * 3) * 20;
    if (i % 2 === 0) p.glow(x, y, 20, 0xffb0f0, 0.08);
    p.limb(x, y, nx, ny, 4, 4, GLITCH_LIGHT, 0.7); p.limb(x, y, nx, ny, 1.6, 1.6, 0xffffff);
    x = nx; y = ny;
  }
}

/** Outline of a broken-off piece of ground: flat top, spiked underside, and the part facing the light. */
function rough(x: number, y: number, w: number, depth: number, seed: number, shoulder: number): { all: Pt[]; right: Pt[] } {
  const n = w > 70 ? 7 : 5, low: Pt[] = [[x, y + depth * shoulder + 3]];
  for (let i = 1; i < n; i++) {
    const f = i / n, dome = Math.sin(f * Math.PI) ** 0.7, tooth = i % 2 ? 1 : 0.5 + rnd(seed + i) * 0.4;
    low.push([x + w * (f + (rnd(seed + i * 3) - 0.5) * 0.06), y + depth * (shoulder + (1 - shoulder) * dome * tooth)]);
  }
  low.push([x + w, y + depth * (shoulder + 0.12) + 3]);
  const cut = Math.floor(n * 0.6), right = low.slice(cut);
  return { all: [[x, y], ...low, [x + w, y]], right: [[right[0][0] - w * 0.03, y], ...right, [x + w, y]] };
}

/** One island. `ragged` 0 flattens the underside, which is where people stand when gravity is reversed. */
export function drawIsland(p: Pix, look: CrashLook, s: Solid, molten: boolean, home: boolean, t: number, ragged: number): void {
  if (s.y > WORLD_H + 4) return;
  const doomed = s.fallIn < CRACK_SECONDS, crack = doomed ? Math.min(1, 1 - s.fallIn / CRACK_SECONDS) : 0, falling = s.fallIn <= 0;
  const floor = s.kind === 'solid' && s.h > 40 && s.y > 200, base = floor ? 8 : s.h;
  const depth = base + Math.min(40, s.w * 0.36) * (floor ? 1 : ragged), x = s.x, y = s.y;
  const sep = falling ? Math.min(12, 3 + (s.y - s.hy) * 0.07) : crack * 2.5, shape = rough(x, y, s.w, depth, s.id * 7.3, Math.min(0.9, base / depth));
  if (!home && !molten && s.y > 60) props(p, look, s, x - (falling ? sep * 0.5 : 0), y);
  const move = (pts: Pt[], d: number): Pt[] => pts.map(([a, b]) => [a + d, b]);
  if (sep < 1) p.poly(shape.all, look.body);
  else { const at = shape.right[1][0], left = shape.all.filter((q) => q[0] <= at); left.push([at - s.w * 0.03, y]); p.poly(move(left, -sep), look.body); }
  p.poly(move(shape.right, sep), look.face);
  if (molten) { surface(p, x, y + 1, s.w, 8, t, look.body, MELT, 2, 0.7); return; }
  const cut = shape.right[0][0];
  if (s.y >= 0) { p.rect(x - sep, y, cut - x, 2, look.edge); p.rect(cut + sep, y, x + s.w - cut, 2, look.edge); }
  if (base > 14 || ragged < 0.5) { p.rect(x + 2, y + base - 1, s.w - 4, 1, look.cityEdge); }
  if (!doomed) return;
  // Cracks run down from the top, then crumbs.
  for (let i = 0; i < 4; i++) {
    const cx = x + s.w * (0.16 + i * 0.22), len = Math.min(depth * 0.7, 26) * Math.min(1, crack * 1.5 - i * 0.12);
    if (len <= 2) continue;
    const mx = cx + (i % 2 ? 4 : -4), my = y + len * 0.5;
    p.line(cx, y, mx, my, GLITCH_LIGHT); p.line(mx, my, cx + (i % 2 ? -2 : 3), y + len, GLITCH);
    p.rect(cx - 1, y, 3, 2, look.body);
  }
  for (let i = 0; i < 6; i++) { const f = (t * 1.3 + rnd(i + s.id)) % 1; p.rect(x + rnd(i * 3 + s.id) * s.w, y + depth * 0.7 + f * f * 60, 2, 2, look.face); }
}

function props(p: Pix, look: CrashLook, s: Solid, x: number, y: number): void {
  if (s.w < 62) return;
  const k = rnd(s.id * 1.9), lampX = x + s.w * (k < 0.5 ? 0.84 : 0.14), tall = s.w > 78;
  if (k < 0.75) { p.limb(lampX, y, lampX + 3, y - 37, 2, 2, look.body); p.rect(lampX - 4, y - 38, 14, 2, look.body); }
  if (!tall || k > 0.25) {
    const w = tall ? 24 : 17, h = tall ? 32 : 22, bx = x + (k < 0.5 ? 5 : s.w - w - 5);
    p.rect(bx, y - h, w, h, look.body); p.rect(bx + w - 5, y - h, 5, h, look.face);
    for (let r = 0; r * 9 + 9 < h; r++) for (let q = 0; q < (tall ? 2 : 1); q++) p.rect(bx + 3 + q * 7, y - h + 5 + r * 9, 4, 5, rnd(s.id + r * 3 + q) < 0.55 ? 0xffc070 : mix(look.body, 0x000000, 0.4));
  }
}

const asCrashed = (w: World): World => Object.create(w, { crashed: { value: true } }) as World;
const looks = new WeakMap<Scene, CrashLook>();
/** One look per place, worked out from its own crash backdrop even when asked before the crash. */
function lookOf(scene: Scene, w: World): CrashLook {
  let l = looks.get(scene);
  if (!l) looks.set(scene, (l = crashLook(scene, asCrashed(w))));
  return l;
}
/** How far an island about to drop is shaken sideways, in whole pixels. The one place that shakes ground. */
export function tremble(s: Solid, t: number): number {
  if (!s.island || s.fallIn <= 0 || s.fallIn >= CRACK_SECONDS) return 0;
  return Math.round(Math.sin(t * 74 + s.id) * (0.8 + (1 - s.fallIn / CRACK_SECONDS) * 1.6));
}

/** Wrap a place so that it gives way to the failing world once the crash comes. Before that it is untouched. */
export function withCrash(scene: Scene, w: World, reduceFlashing: () => boolean): Scene & { warm(p: Pix): void } {
  let look: CrashLook | null = null, amount = 0, calm = false, ragged = 1, last = 0;
  // Whole islands are pictures; only cracking, melting or flattening ones are drawn afresh.
  const whole = new Map<string, Pix>();
  const ground = (p: Pix, s: Solid, kind: Solid['kind'], t: number): void => {
    // Crates stay crates, and draining water stays water.
    const keeps = !s.island || (s.kind === 'solid' && s.mat === 'wood' && s.w < 60);
    if (calm || !look || keeps || amount < 0.25 + rnd(s.id) * 0.6) scene.solid(p, s, kind, w, t);
    else if (s.y < WORLD_H) {
      const home = s.id === w.save.solidId, flat = ragged < 0.02, molten = kind === 'liquid';
      if (molten || s.fallIn < CRACK_SECONDS || !(flat || ragged > 0.98)) { drawIsland(p, look, s, molten, home, t, ragged); return; }
      const key = `${s.id}${flat}${home}`;
      let pic = whole.get(key);
      if (!pic) {
        pic = new Pix(Math.ceil(s.w) + 16, 44 + Math.ceil(s.h) + 44);
        pic.ox = s.x - 8; pic.oy = s.y - 44;
        drawIsland(pic, look, s, false, home, t, flat ? 0 : 1);
        whole.set(key, pic.seal());
      }
      p.blit(pic, s.x - 8, s.y - 44);
    }
  };
  return {
    warm(p) {
      look = lookOf(scene, w);
      scene.backdrop(p, asCrashed(w), 0, false);
      drawFailingSky(p, look, 0, 0.5, 0, false);
      for (const s of w.solids) drawIsland(p, look, s, false, false, 0, 1);
    },
    get rim() { return amount > 0.6 ? 0xffc0a8 : scene.rim; },
    backdrop(p, _w, t, isCalm) {
      const wasCalm = calm;
      calm = isCalm;
      if (!w.crash || calm) { if (!w.crash) amount = 0; scene.backdrop(p, w, t, calm); return; }
      amount = Math.min(1, w.crash.age / TAKEOVER);
      ragged += ((w.isActive('gravity') ? 0 : 1) - ragged) * (1 - Math.exp(-Math.max(0, t - last) * 8));
      last = t;
      look ??= lookOf(scene, w);
      // Fully gone, the place still has to know that this is not the calm pass: run it with nothing to draw on.
      if (amount >= 1) p.clipRect(0, 0, 0, 0);
      if (amount < 1 || wasCalm) scene.backdrop(p, w, t, false);
      p.noClip();
      drawFailingSky(p, look, t, amount, w.crash.age, reduceFlashing());
    },
    solid(p, s, kind, _w, t) {
      const j = calm || reduceFlashing() ? 0 : tremble(s, t);
      p.ox -= j;
      ground(p, s, kind, t);
      p.ox += j;
    },
  };
}
