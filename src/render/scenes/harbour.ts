import { WORLD_H, WORLD_W, type Solid } from '../../sim/types.ts';
import type { Scene } from '../scene.ts';
import type { Color, Pix } from '../pix.ts';
import { bands, frozen, lay, layer, molten, rnd, slab, surface, truss } from './terrain.ts';

/** Old Harbour: blue night, crescent moon, dark skyline, brick quays and a lit boat. */
const NIGHT = {
  sky: [[0, 0x0a1430], [30, 0x10204c], [82, 0x183468], [134, 0x245080], [180, 0x3c7894], [214, 0x71a7a8]],
  tall: 0x1c3c68, tallLit: 0x28507c, low: 0x10264a, lowLit: 0x183258, window: 0xffd881, moon: 0xf4f4d8,
  far: 0x0c2038, water: 0x183c5c, glint: 0x71a7a8, glint2: 0x3c7a94, quayFar: 0xb0d0b0,
  stone: 0x1c2440, brick: 0x28345a, lip: 0x8898a8, end: 0x3c4c74, streak: 0x3d4b81,
  steel: 0x0a1628, steelLit: 0x8898a8, steelMid: 0x16284a, girder: 0x14284c, wood: 0x2a2030, woodLit: 0xb07850, post: 0x080c1c,
};
const DAY: typeof NIGHT = {
  sky: [[0, 0x68aab8], [82, 0x78b8b8], [134, 0x90c8bc], [180, 0xa8d0b8], [214, 0xe8ecbc]],
  tall: 0x70a8a8, tallLit: 0x80b4ae, low: 0x488890, lowLit: 0x589898, window: 0xd8ecc8, moon: 0xfffbe0,
  far: 0x38808c, water: 0x3f98a4, glint: 0xd8f4e0, glint2: 0x7cc4c0, quayFar: 0xe8f0c8,
  stone: 0x285058, brick: 0x38666a, lip: 0xc8e4c0, end: 0x5c8c88, streak: 0x3d4b81,
  steel: 0x1c4650, steelLit: 0xc8e4c0, steelMid: 0x2e626a, girder: 0x528e94, wood: 0x5c4840, woodLit: 0xe0a870, post: 0x1c3c48,
};
const HORIZON = 274;

function skyline(p: Pix, c: typeof NIGHT, seed: number, step: number, lo: number, hi: number, face: Color, lit: Color, windows: boolean): void {
  for (let i = 0, x = -12; x < WORLD_W; i++) {
    const r = rnd(seed + i), w = step * (0.7 + rnd(seed + i * 3.1) * 0.8), h = lo + r * (hi - lo), y = HORIZON - h, lean = rnd(seed + i * 7.7) < 0.4 ? 4 : 0;
    p.poly([[x, y + lean], [x + w, y], [x + w, HORIZON], [x, HORIZON]], face);
    p.poly([[x + w * 0.68, y + lean * 0.3], [x + w, y], [x + w, HORIZON], [x + w * 0.68, HORIZON]], lit);
    if (rnd(seed + i * 5.3) < 0.3) p.rect(x + w * 0.4, y - 12 - r * 10, 1, 16 + r * 10, face);
    if (windows) for (let k = 0; k < 3; k++) if (rnd(seed + i * 11 + k) < 0.5) p.rect(x + 4 + Math.floor(rnd(i + k * 9) * (w * 0.5 - 4)), y + 9 + k * 11, 2, 2, c.window);
    x += w + (rnd(seed + i * 2.3) < 0.4 ? step * (windows ? 0.3 : 1.1) : 0);
  }
}
const paint = (c: typeof NIGHT, calm: boolean) => (p: Pix) => {
  bands(p, c.sky as [number, number][]);
  if (calm) p.disc(214, 104, 26, c.moon);
  else {
    // The dark part of the crescent takes the colour of the lighter band it sits in.
    const m = 214, n = 102;
    for (let j = -26; j <= 26; j++) {
      const a = Math.round(Math.sqrt(26 * 26 - j * j)), q = 24 * 24 - (j + 5) * (j + 5), b = q > 0 ? Math.round(Math.sqrt(q)) - 11 : -99;
      p.rect(m - a, n + j, a * 2, 1, 0x183468);
      if (b < a) p.rect(m + Math.max(-a, b), n + j, a - Math.max(-a, b), 1, c.moon);
    }
  }
  skyline(p, c, 3, 34, 70, 150, c.tall, c.tallLit, false);
  skyline(p, c, 41, 26, 40, 82, c.tall, c.tallLit, false);
  skyline(p, c, 77, 24, 30, 66, c.low, c.lowLit, true);
  p.rect(0, HORIZON, WORLD_W, WORLD_H - HORIZON, c.far);
  p.rect(0, 280, 180, 8, c.quayFar); p.rect(480, 280, 160, 8, c.quayFar);
  // What the platforms hang from: crane legs at both ends, cables to the cargo, posts under the decks.
  for (const [x, w] of [[154, 14], [472, 14]]) {
    for (let y = 44, i = 0; y < 286; y += 22, i++) { p.limb(x + (i % 2 ? 1 : w - 1), y, x + (i % 2 ? w - 1 : 1), Math.min(286, y + 22), 2, 2, c.girder); p.rect(x, y, w, 2, c.girder); }
    p.rect(x, 44, 3, 242, c.girder); p.rect(x + w - 3, 44, 3, 242, c.girder); p.rect(x + w - 1, 44, 1, 242, c.steelMid);
  }
  for (const x of [288, 374]) p.rect(x, 44, 1, 52, c.steel);
  for (const [x0, x1] of [[270, 331], [390, 331]]) p.line(x0, 220, x1, 176, c.steel);
  p.rect(331, 104, 1, 72, c.steel); p.rect(328, 172, 7, 6, c.steel); p.rect(328, 172, 7, 1, c.steelLit);
  for (const [x, y, h] of [[46, 230, 56], [138, 230, 56], [518, 230, 56], [600, 230, 56], [52, 104, 118], [130, 104, 118], [540, 104, 118], [608, 104, 118]]) p.rect(x, y, 3, h, c.girder);
};
const night = layer(paint(NIGHT, false)), day = layer(paint(DAY, true));
const LAMPS = [24, 104, 536, 624];
let c = NIGHT;

export const harbour: Scene = {
  rim: 0xd8e4d0,
  backdrop(p, w, t, calm) {
    c = calm ? DAY : NIGHT;
    lay(p, calm ? day() : night());
    const melted = !calm && w.isActive('swap');
    LAMPS.forEach((x, i) => {
      const lean = melted ? Math.sin(t * 0.8 + i * 2) * 2 + (i % 2 ? -6 : 6) : 0, sink = melted ? 5 : 0, y = 238 + sink;
      p.limb(x, 290, x + lean, y, 3, 2, c.post);
      if (!calm) p.glow(x + lean, y + 3, 36, 0xffe0b0, 0.09);
      p.rect(x + lean - 7, y - 3, 14, 3, calm ? c.post : 0x3b3532); p.rect(x + lean - 5, y, 10, 2, calm ? 0xf4fff0 : 0xfefec5);
    });
  },
  solid(p, s, kind, w, t) {
    if (s.mat === 'water') {
      if (kind === 'solid') { frozen(p, s, 0xe8fff4, 0x8cc8d0, 0x5ca4b8, 0xa2dce0); return; }
      surface(p, s.x, s.y + 2, s.w, s.h, t * 0.7, c.water, null, 0, 0.7);
      for (let i = 0; i < s.w / 34; i++) {
        const y = s.y + 9 + Math.floor(rnd(i) * 17), len = 12 + rnd(i * 3) * 16, x = s.x + 4 + ((i * 37 + Math.sin(t * 0.5 + i) * 7) % Math.max(1, s.w - 36));
        p.rect(x, y, len, 1, i % 2 ? c.glint : c.glint2); p.rect(x - 2, y + 3, len * 0.7, 1, c.glint2);
      }
      return;
    }
    if (kind === 'liquid') { molten(p, s, t, 0x1c2440, c.streak); return; }
    if (s.mat === 'stone') { quay(p, s); return; }
    if (s.w === 104 && s.mat === 'wood') { boat(p, s, t, w.isActive('swap')); return; }
    if (s.y < 0) {
      p.rect(s.x, 0, s.w, 14, c.steel); truss(p, s.x, 12, s.w, s.y + s.h - 12, c.steel, 32);
      p.rect(s.x, s.y + s.h - 5, s.w, 5, c.steel); p.rect(s.x, s.y + s.h - 5, s.w, 1, c.steelMid); p.rect(s.x + s.w - 2, 0, 2, s.y + s.h, c.steelMid);
      return;
    }
    if (s.mat === 'wood') {
      slab(p, s, c.wood, c.woodLit, c.post);
      if (s.w > 60) for (let x = s.x + 14; x < s.x + s.w - 4; x += 20) p.rect(x, s.y + 2, 1, 4, c.post);
      return;
    }
    slab(p, s, c.steelMid, c.steelLit, c.steel);
    for (let x = s.x + 6; x < s.x + s.w - 4; x += 12) p.rect(x, s.y + 3, 6, 2, c.steel);
  },
};

function quay(p: Pix, s: Solid): void {
  p.rect(s.x, s.y, s.w, s.h, c.stone);
  for (let j = 0, y = s.y + 6; y < Math.min(WORLD_H, s.y + s.h); y += 8, j++) {
    for (let x = s.x + 2 + (j % 2) * 9; x < s.x + s.w - 4; x += 18) p.rect(x, y, Math.min(15, s.x + s.w - 4 - x), 6, c.brick);
  }
  const right = s.x + s.w < WORLD_W;
  p.rect(right ? s.x + s.w - 3 : s.x, s.y, 3, s.h, c.end);
  p.rect(s.x, s.y, s.w, 2, c.lip);
}
function boat(p: Pix, s: Solid, t: number, stuck: boolean): void {
  // Rock about the middle of the deck. Kept small, so feet stay on it.
  const a = stuck ? 0.045 : Math.sin(t * 1.1) * 0.022, mx = s.x + s.w / 2, bob = stuck ? 0 : Math.sin(t * 1.7) * 0.6;
  const at = (x: number, y: number): [number, number] => [mx + x - y * a, s.y + y + x * a + bob], L = s.w / 2;
  p.poly([at(-L + 3, 2), at(L - 3, 2), at(L - 14, 19), at(-L + 12, 17)], c === NIGHT ? 0x0a1024 : 0x20424e);
  p.poly([at(-L + 7, 9), at(L - 8, 9), at(L - 9, 11), at(-L + 8, 11)], c === NIGHT ? 0x1a2440 : 0x38646a);
  p.poly([at(-L - 2, -1), at(L + 3, -1), at(L, 3), at(-L, 3)], 0xf18649); p.poly([at(-L, 1), at(L, 1), at(L, 3), at(-L, 3)], 0xd16641);
  p.limb(...at(40, 0), ...at(39, -50), 2, 1.4, c.post); p.line(...at(39, -46), ...at(L, -1), c.post);
  if (c === NIGHT) { const g = at(-34, -10); p.glow(g[0], g[1], 30, 0xffe0a0, 0.09); }
  p.poly([at(-46, -1), at(-46, -18), at(-23, -20), at(-20, -1)], c === NIGHT ? 0x191c29 : 0x2c5058);
  p.poly([at(-50, -17), at(-19, -19), at(-19, -22), at(-50, -20)], 0xd0794c);
  p.poly([at(-42, -6), at(-42, -14), at(-26, -15), at(-26, -6)], 0xffff93);
  // Lamplight broken up on the water.
  if (!stuck) for (let j = 0, y = s.y + 21; y < WORLD_H; y += 4, j++) p.rect(mx - 42 + Math.sin(t * 2 + j * 1.9) * 5, y, 12 - (j % 3) * 2, 1, c.moon);
}
