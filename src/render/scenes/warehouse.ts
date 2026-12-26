import { WORLD_H, WORLD_W, type Solid } from '../../sim/types.ts';
import type { Scene } from '../scene.ts';
import type { Pix, Pt } from '../pix.ts';
import { bands, frozen, lay, layer, molten, rnd, slab, truss } from './terrain.ts';

/** Loading Bay: a violet hall, tall windows full of sunset, and shafts of light falling across the wall. */
const DUSK = {
  wall: [[0, 0x0c0a20], [28, 0x141030], [44, 0x1c1840], [118, 0x282050], [178, 0x342860], [232, 0x40306c]],
  rail: 0x50407c, post: 0x141030, postLit: 0x281a38, edge: 0x50407c, glassHi: 0xf0b898, glassLo: 0xc88098, sunHi: 0xffc2a0, sunLo: 0xdc8aa0, bar: 0x3c2a58,
  shaft: 0xfc8cb0, shaftA: 0.1, floor: 0x0c0a20, floorTop: 0x7058a0, floorLit: 0x201428, dust: 0xffcca3,
  box: 0x804e70, boxDark: 0x6c4468, boxSide: 0xb46e84, boxTop: 0xf4aa98, boxLine: 0x3c2050,
  steel: 0x1a1434, steelMid: 0x30244e, steelLit: 0xa078a8, shade: 0x0c0a20, back: 0x2a1c44, streak: 0x50407c, stripe: 0xc87850,
};
const NOON: typeof DUSK = {
  wall: [[0, 0x285058], [28, 0x38707c], [44, 0x488890], [118, 0x589898], [178, 0x68a4a0], [232, 0x78b0a8]],
  rail: 0x90c4b4, post: 0x38707c, postLit: 0x488890, edge: 0xa8d0b8, glassHi: 0xe4f4dc, glassLo: 0xc4e4d0, sunHi: 0xfffbe0, sunLo: 0xe4f4d8, bar: 0x407e88,
  shaft: 0xfff8d0, shaftA: 0.16, floor: 0x143440, floorTop: 0xa8d8b0, floorLit: 0x285058, dust: 0xffffff,
  box: 0xb08c68, boxDark: 0x987858, boxSide: 0xd4b080, boxTop: 0xf4e0b0, boxLine: 0x5c5048,
  steel: 0x28545c, steelMid: 0x3c7078, steelLit: 0xc8e4c0, shade: 0x143440, back: 0x508c90, streak: 0x50407c, stripe: 0xe0a058,
};
const PITCH = 80, WIN = 54, TOP = 46, LOW = 176, SLOPE = 0.45, FLOOR = 286;

function box(p: Pix, k: typeof DUSK, x: number, y: number, w: number, h: number): void {
  const side = Math.max(3, Math.round(w * 0.2));
  p.rect(x, y, w, h, k.box); p.rect(x + w - side, y, side, h, k.boxSide);
  p.poly([[x, y + h * 0.3], [x + (w - side) * 0.75, y + h], [x, y + h]], k.boxDark);
  p.line(x, y + 2, x + w - side, y + h - 1, k.boxLine); p.rect(x, y, w, 1.6, k.boxTop);
}
const paint = (k: typeof DUSK) => (p: Pix) => {
  bands(p, k.wall as [number, number][]);
  for (let i = 0; i < WORLD_W / PITCH; i++) {
    const x = i * PITCH, a = x + 8;
    p.rect(x + PITCH - 14, 28, 12, FLOOR - 28, k.post); p.rect(x + PITCH - 9, 60, 7, FLOOR - 60, k.postLit); p.rect(x + PITCH - 2, 26, 3, FLOOR - 26, k.edge);
    p.rect(a, TOP, WIN, LOW - TOP, k.glassLo); p.rect(a, TOP, WIN, 56, k.glassHi);
    // The part of the pane the low sun strikes directly.
    p.poly([[a, TOP], [a + WIN, TOP], [a + WIN, LOW], [a + (LOW - TOP) * SLOPE, LOW]], k.sunLo);
    p.poly([[a, TOP], [a + WIN, TOP], [a + WIN, TOP + 56], [a + 56 * SLOPE, TOP + 56]], k.sunHi);
    for (const f of [1 / 3, 2 / 3]) p.rect(a + WIN * f - 1, TOP, 1.6, LOW - TOP - 2, k.bar);
    p.rect(a, TOP + 59, WIN - 2, 3, k.bar); p.rect(a, TOP + 122, WIN - 2, 2, k.bar);
  }
  const glass = (y: number, x: number) => y >= TOP && y < LOW && ((x % PITCH) + PITCH) % PITCH >= 8 && ((x % PITCH) + PITCH) % PITCH < 8 + WIN;
  for (let y = TOP; y < WORLD_H; y++) for (let i = -2; i < 9; i++) {
    const x0 = Math.round(i * PITCH + 8 + (y - TOP) * SLOPE);
    // Shafts light the wall and never the panes, which are lit already.
    let from = -1;
    if (y < FLOOR) for (let x = x0; x <= x0 + WIN; x++) { const on = x < x0 + WIN && !glass(y, x); if (on && from < 0) from = x; if (!on && from >= 0) { p.span(y, from, x, k.shaft, k.shaftA); from = -1; } }
  }
  p.rect(0, 26, WORLD_W, 1, k.rail);
  // Racking uprights and what is stored behind them.
  for (const [x, y] of [[24, 98], [114, 98], [524, 98], [614, 98], [156, 160], [234, 160], [404, 160], [482, 160]]) { p.rect(x, y, 3, FLOOR - y, k.steel); p.rect(x + 2, y, 1, FLOOR - y, k.steelMid); }
  for (const [x, y, w, h] of [[34, 204, 22, 18], [58, 208, 16, 14], [532, 206, 18, 16], [578, 200, 26, 22], [590, 188, 13, 12], [166, 144, 18, 16], [212, 148, 14, 12], [416, 146, 15, 14], [456, 142, 22, 18]]) {
    p.rect(x, y, w, h, k.back); p.rect(x + w - 3, y, 3, h, k.bar); p.rect(x, y, w, 1, k.boxDark);
  }
  for (const x of [240, 400]) p.rect(x, 26, 1, 72, k.steel);
  for (const x of [276, 363]) p.rect(x, 106, 1, 86, k.steel);
};
const dusk = layer(paint(DUSK)), noon = layer(paint(NOON));
let k = DUSK, still = false;

export const warehouse: Scene = {
  rim: 0xffd0a8,
  backdrop(p, _w, t, calm) {
    k = calm ? NOON : DUSK; still = calm;
    lay(p, calm ? noon() : dusk());
    for (let i = 0; i < 46; i++) {
      const x = (rnd(i) * WORLD_W + t * (2 + rnd(i * 3) * 4)) % WORLD_W, y = 40 + ((rnd(i * 5) * 240 + t * (3 + rnd(i * 7) * 4) + Math.sin(t + i) * 3) % 240);
      p.px(x, y, k.dust, 0.9);
    }
  },
  solid(p, s, kind, w, t) {
    if (kind === 'liquid') { molten(p, s, t, 0x15112e, k.streak); return; }
    if (s.mat === 'water') { frozen(p, s, 0xf4f0ff, 0xb8a8dc, 0x8878b8, 0xdcd0f4); return; }
    if (s.mat === 'stone') { floor(p, s); return; }
    // Drain gratings only show once the concrete round them has melted.
    if (s.y > FLOOR) { if (still || !w.isActive('swap')) return; for (let x = s.x; x < s.x + s.w; x += 6) p.rect(x, s.y, 4, 3, k.steelLit); p.rect(s.x, s.y + 2, s.w, 1, k.steelMid); return; }
    if (s.mat === 'wood' && s.kind === 'solid') { box(p, k, s.x, s.y, s.w, s.h); return; }
    if (s.y < 0) { duct(p, s); return; }
    if (s.kind === 'solid') { dock(p, s); return; }
    slab(p, s, s.mat === 'wood' ? k.boxDark : k.steelMid, s.mat === 'wood' ? k.boxTop : k.steelLit, k.steel);
    if (s.w > 150) truss(p, s.x + 4, s.y + 7, s.w - 8, 10, k.steel, 14);
    else for (let x = s.x + 8; x < s.x + s.w - 6; x += 16) p.rect(x, s.y + 3, 8, 2, k.steel);
  },
};

function floor(p: Pix, s: Solid): void {
  p.rect(s.x, s.y, s.w, s.h, k.floor);
  const y1 = Math.min(s.y + s.h, WORLD_H + 4), h = y1 - s.y;
  for (let i = -3; i < 9; i++) {
    const a = i * PITCH + 8 + (s.y - TOP) * SLOPE, clip = (v: number) => Math.max(s.x, Math.min(s.x + s.w, v));
    if (a + WIN + h * SLOPE < s.x || a > s.x + s.w) continue;
    const pts: Pt[] = [[clip(a), s.y], [clip(a + WIN), s.y], [clip(a + WIN + h * SLOPE), y1], [clip(a + h * SLOPE), y1]];
    p.poly(pts, k.floorLit);
  }
  p.rect(s.x, s.y, s.w, 2, k.floorTop);
}
function dock(p: Pix, s: Solid): void {
  p.rect(s.x, s.y, s.w, s.h, k.steelMid); p.rect(s.x, s.y + 9, s.w, s.h - 9, k.steel);
  for (let x = s.x + 4; x < s.x + s.w - 6; x += 12) p.poly([[x + 4, s.y + 3], [x + 9, s.y + 3], [x + 5, s.y + 8], [x, s.y + 8]], k.stripe);
  for (const x of [s.x + 12, s.x + s.w - 34]) { p.rect(x, s.y + 13, 22, s.h - 13, k.shade); p.rect(x, s.y + 13, 22, 1, k.steelMid); }
  p.rect(s.x + s.w - 3, s.y, 3, s.h, k.edge); p.rect(s.x, s.y, s.w, 2, k.steelLit);
}
function duct(p: Pix, s: Solid): void {
  const b = s.y + s.h;
  p.rect(s.x, 0, s.w, b, k.steel); p.rect(s.x, b - 12, s.w, 12, k.steelMid); p.rect(s.x, b - 12, s.w, 1, k.edge); p.rect(s.x, b - 2, s.w, 2, k.shade);
  for (let x = s.x + 8; x < s.x + s.w - 8; x += 7) p.rect(x, b - 8, 4, 4, k.shade);
  p.rect(s.x + s.w - 3, 0, 3, b, k.edge); p.rect(s.x + s.w / 2 - 1, 0, 2, b - 12, k.shade);
}
