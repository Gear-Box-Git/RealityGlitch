import { WORLD_H, WORLD_W, type Solid } from '../../sim/types.ts';
import type { Scene } from '../scene.ts';
import type { Color, Pix } from '../pix.ts';
import { bands, frozen, lay, layer, mast, molten, rnd, slab, surface, truss } from './terrain.ts';

/** Signal Hill: the one bright place. Pale sage sky before snow, white ground, a dark mast with red lamps. */
const SNOW = {
  sky: [[0, 0x6c8a7c], [26, 0x86a490], [74, 0xa0bca2], [122, 0xbad0b2], [168, 0xd2e0c2], [206, 0xe6ecd0]],
  sun: 0xfbfae2, peak: 0xaac2ac, peakLit: 0xeef2dc, ridge: 0x86a694, ridgeLit: 0xc2d4bc, pineFar: 0x628070, pine: 0x35544a, pineLit: 0x4a6c5c,
  drift: 0xd6e2d0, snow: 0xf8faec, snowSide: 0xc6d6c8, snowDeep: 0xa4bab0, rock: 0x54706a, stripe: 0x8aa49c,
  steel: 0x1e322e, steelMid: 0x35504a, wood: 0x4c4a3c, woodMid: 0x3a3a30, hut: 0x2c443e, hutLit: 0x3d5a50, window: 0xffd881,
  far: 0x7aa096, water: 0x4c7c78, glint: 0xc8e4d0, lamp: 0xe8442c,
};
const CLEAR: typeof SNOW = {
  sky: [[0, 0x58a4b4], [26, 0x68b0bc], [74, 0x7cbcc0], [122, 0x98ccc4], [168, 0xb8dcc8], [206, 0xe0eccc]],
  sun: 0xfffce0, peak: 0x94c0c0, peakLit: 0xf8fff4, ridge: 0x70a8a8, ridgeLit: 0xd4ecdc, pineFar: 0x589898, pine: 0x38707c, pineLit: 0x488890,
  drift: 0xdcf0e4, snow: 0xfcfff4, snowSide: 0xc4e0dc, snowDeep: 0x98c4c4, rock: 0x488890, stripe: 0x80b0b0,
  steel: 0x1e4450, steelMid: 0x386470, wood: 0x6c5844, woodMid: 0x54483c, hut: 0x3c6c74, hutLit: 0x508490, window: 0xf4fff0,
  far: 0x58a0a8, water: 0x3f98a4, glint: 0xd8f4e0, lamp: 0xff6a4a,
};
const BASE = 280, CX = 320;

function pine(p: Pix, x: number, y: number, h: number, c: Color, lit: Color | null, snow: Color | null): void {
  p.rect(x - 1, y - 4, 2, 5, c);
  for (let i = 0; i < 4; i++) {
    const b = y - 3 - (i * h) / 4.6, w = (h * 0.23) * (1 - i * 0.2), top = b - h * 0.34;
    p.poly([[x - w, b], [x, top], [x + w, b]], c);
    if (lit !== null) p.poly([[x + w * 0.15, b], [x, top], [x + w, b]], lit);
    if (snow !== null) p.poly([[x, top], [x + w * 0.62, b - h * 0.13], [x + w * 0.1, b - h * 0.17]], snow);
  }
}
const paint = (c: typeof SNOW) => (p: Pix) => {
  bands(p, c.sky as [number, number][]);
  p.disc(468, 128, 30, c.sun);
  const range = (seed: number, step: number, y: number, amp: number, face: Color, lit: Color) => {
    for (let i = -1, x = -step; x < WORLD_W + step; i++, x += step) {
      const h = amp * (0.55 + rnd(seed + i) * 0.45), m = x + step * (0.4 + rnd(seed * 3 + i) * 0.2), half = step * 0.95;
      p.poly([[m - half, BASE], [m, y - h], [m + half, BASE]], face);
      p.poly([[m, y - h], [m + half, BASE], [m + half * 0.5, BASE], [m + half * 0.24, y - h * 0.32], [m + half * 0.08, y - h * 0.45], [m + half * 0.05, y - h * 0.7]], lit);
    }
  };
  range(5, 118, 210, 86, c.peak, c.peakLit);
  range(23, 84, 236, 62, c.ridge, c.ridgeLit);
  for (let i = 0; i < 66; i++) pine(p, i * 10 + rnd(i) * 6 - 6, 264 + rnd(i * 4) * 6, 24 + rnd(i * 9) * 20, c.pineFar, null, null);
  p.poly([[0, 264], [80, 258], [190, 268], [320, 262], [440, 269], [560, 259], [640, 265], [640, 316], [0, 316]], c.drift);
  p.poly([[0, 274], [120, 270], [260, 278], [400, 272], [540, 279], [640, 273], [640, 316], [0, 316]], c.snowSide);
  for (const [x, h] of [[8, 74], [30, 58], [152, 62], [200, 50], [222, 38], [430, 44], [452, 66], [488, 54], [612, 60], [634, 80]]) pine(p, x, 284, h, c.pine, c.pineLit, c.snow);
  hut(p, c, 48, 230, 70); hut(p, c, 524, 230, 66);
  // Struts for the outer decks, then the mast itself with its guy wires.
  for (const [x, y] of [[54, 104], [112, 104], [526, 104], [584, 104]]) { p.rect(x, y, 2, 118, c.steelMid); p.line(x, y + 14, x + 14, y, c.steelMid); }
  for (const [x, y] of [[150, 166], [206, 166], [430, 166], [488, 166]]) p.rect(x, y, 2, 120, c.steelMid);
  for (const [x, y] of [[132, 286], [508, 286], [30, 250], [610, 250]]) p.line(CX, 22, x, y, c.steelMid);
  mast(p, CX - 18, 118, 36, 130, c.steel, 32); mast(p, CX - 11, 54, 22, 64, c.steel, 21); mast(p, CX - 5, 8, 10, 46, c.steel, 11);
  p.rect(CX + 16, 118, 1, 130, c.steelMid); p.rect(CX + 9, 54, 1, 64, c.steelMid);
  p.rect(CX - 1, 0, 2, 10, c.steel);
  for (const [x, y, r, f] of [[CX - 24, 86, 13, -1], [CX + 26, 148, 15, 1]]) dish(p, c, x, y, r, f);
};
function hut(p: Pix, c: typeof SNOW, x: number, y: number, w: number): void {
  p.rect(x, y, w, 56, c.hut); p.rect(x + w * 0.7, y, w * 0.3, 56, c.hutLit);
  for (let j = y + 8; j < 286; j += 8) p.rect(x, j, w, 1, c.steel);
  for (const f of [0.14, 0.4]) { p.rect(x + w * f, y + 14, 12, 14, c.steel); p.rect(x + w * f + 1, y + 15, 10, 12, c.window); p.rect(x + w * f + 5, y + 15, 1, 12, c.steel); p.rect(x + w * f - 1, y + 28, 14, 2, c.snow); }
  p.rect(x + w * 0.78, y + 26, 11, 30, c.steel);
}
function dish(p: Pix, c: typeof SNOW, x: number, y: number, r: number, f: number): void {
  p.disc(x, y, r, c.steelMid); p.disc(x + f * 3, y - 1, r - 2, c.snowSide); p.disc(x + f * 4, y - 2, r - 5, c.snow);
  p.line(x + f * 3, y, x + f * (r + 5), y - 5, c.steel); p.rect(x + f * (r + 5) - 1, y - 6, 3, 3, c.steel);
}
const snowy = layer(paint(SNOW)), clear = layer(paint(CLEAR));
let c = SNOW;

export const tower: Scene = {
  rim: 0xfffdf0,
  backdrop(p, _w, t, calm) {
    c = calm ? CLEAR : SNOW;
    lay(p, calm ? clear() : snowy());
    // Aircraft lamps breathe in turn, slowly enough to be no strobe.
    [[CX, 6], [CX - 50, 114], [CX + 70, 178]].forEach(([x, y], i) => {
      const on = Math.sin(t * 1.3 - i * 1.1);
      if (on > -0.2 && !calm) p.glow(x, y, on > 0.5 ? 20 : 14, c.lamp, 0.13);
      p.disc(x, y, 3, on > -0.2 ? c.lamp : 0x7c3a30); if (on > 0.5) p.rect(x - 1, y - 1, 2, 2, 0xffe0c0);
    });
    if (calm) return;
    for (let i = 0; i < 110; i++) {
      const v = 16 + rnd(i * 3) * 26, y = (rnd(i) * WORLD_H + t * v) % WORLD_H, x = (((rnd(i * 7) * WORLD_W - t * v * 0.5 + Math.sin(t + i) * 5) % WORLD_W) + WORLD_W) % WORLD_W, s = i % 4 ? 1 : 2;
      p.rect(x, y, s, s, 0xffffff);
    }
  },
  solid(p, s, kind, _w, t) {
    if (s.mat === 'water') {
      if (kind === 'solid') { frozen(p, s, 0xffffff, 0xb4dcd4, 0x84bcb8, 0xd4f0e8); return; }
      surface(p, s.x, s.y + 1, s.w, s.h, t * 0.6, c.water, null, 0, 0.6);
      for (let i = 0; i < 4; i++) p.rect(s.x + 6 + ((i * 23 + Math.sin(t * 0.6 + i) * 4) % (s.w - 28)), s.y + 9 + i * 5, 10 + (i % 3) * 5, 1, c.glint);
      return;
    }
    if (kind === 'liquid') { molten(p, s, t, 0x8ea8a4, 0xc6d6c8); return; }
    if (s.mat === 'stone') { bank(p, s); return; }
    if (s.mat === 'wood') {
      slab(p, s, c.wood, c.snow, c.woodMid);
      if (s.w > 40) drifted(p, s);
      return;
    }
    slab(p, s, c.steelMid, c.snow, c.steel);
    if (s.w > 70) truss(p, s.x + 8, s.y + 6, s.w - 16, 9, c.steel, 12);
    drifted(p, s);
  },
};
/** Snow lying unevenly along a deck, with icicles under it. */
function drifted(p: Pix, s: Solid): void {
  for (let x = s.x + 2, i = 0; x < s.x + s.w - 10; i++) { const w = 6 + rnd(s.id + i) * 14; if (i % 2) p.rect(x, s.y + 2, Math.min(w, s.x + s.w - x), 1 + (i % 3 ? 1 : 0), c.snow); x += w; }
  for (let i = 0; i < s.w / 11; i++) { const x = s.x + 3 + rnd(s.id * 2 + i) * (s.w - 6), h = 2 + Math.floor(rnd(i * 5 + s.id) * 5); p.rect(x, s.y + s.h, 1, h, c.snow); }
}
function bank(p: Pix, s: Solid): void {
  const x1 = s.x + s.w, plinth = s.y < 280;
  if (plinth) {
    p.rect(s.x, s.y, s.w, s.h, c.rock); p.rect(x1 - 22, s.y, 22, s.h, c.stripe);
    for (let y = s.y + 11; y < s.y + s.h; y += 10) p.rect(s.x, y, s.w, 1, c.steelMid);
    p.rect(s.x - 3, s.y, s.w + 6, 5, c.snowSide); p.rect(s.x - 3, s.y, s.w + 6, 3, c.snow);
    return;
  }
  p.rect(s.x, s.y, s.w, s.h, c.snowDeep); p.rect(s.x, s.y, s.w, 10, c.snowSide);
  for (let x = s.x, i = 0; x < x1; i++) { const w = 14 + rnd(i + s.w) * 26, h = 3 + Math.floor(rnd(i * 3 + s.w) * 4); p.rect(x, s.y, Math.min(w, x1 - x), h, c.snow); p.rect(x + 6, s.y + 10, Math.min(w * 0.7, Math.max(0, x1 - x - 6)), h - 1, c.snowSide); x += w; }
  for (let i = 0; i < s.w / 26; i++) p.rect(s.x + rnd(i * 9 + s.w) * (s.w - 14), s.y + 17 + rnd(i * 4) * 11, 6 + rnd(i) * 7, 2, c.stripe);
}
