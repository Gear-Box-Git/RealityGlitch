import { Pix, type Color, type Pt } from '../pix.ts';
import { GLITCH } from '../palette.ts';
import { ROOF_DUSK as C } from './rooftop.ts';
import { birds, cloud, drift, hash, lit, sky, skyline, steam, tower } from './stagekit.ts';

/** Where the figures stand: the roof's walking surface, for a backdrop h pixels tall. */
export const titleFloor = (h: number): number => Math.round(h * 0.81);
/** The lit roof between the aerial and the water tower. */
export const titleRoof = (w: number): { x: number; w: number } => ({ x: Math.round(w * 0.16), w: Math.round(w * 0.68) });

const VOID: Color = 0x2c0c40, VOID_NEAR: Color = 0x4f1356, SPARK: Color = 0xf4d8ff;
/** The tear in the sky, as fractions of the width along it and of its half-height: top edge, then bottom. */
const TOP: readonly Pt[] = [[0, 0], [0.09, -0.16], [0.24, -0.34], [0.42, -0.1], [0.58, 0.02], [0.74, 0.1], [0.88, 0.62], [1, 1]];
const LOW: readonly Pt[] = [[0.9, 1.02], [0.79, 0.98], [0.67, 0.78], [0.55, 1.5], [0.42, 1.42], [0.31, 0.72], [0.16, 0.5], [0.07, 0.22]];

let still: { back: Pix; front: Pix } | null = null;

function build(w: number, h: number): { back: Pix; front: Pix } {
  const back = new Pix(w, h), front = new Pix(w, h), f = titleFloor(h), k = h / 180, sunX = Math.round(w * 0.71);
  sky(back, [[0, C.sky[0][1]], [19 * k, C.sky[1][1]], [38 * k, C.sky[2][1]], [56 * k, C.sky[3][1]], [75 * k, C.sky[4][1]], [94 * k, C.sky[5][1]], [112 * k, C.sky[6][1]]], w, h);
  back.disc(sunX, f - 34 * k, 30 * k, C.sun);
  for (const y of [f - 26 * k, f - 19 * k]) back.rect(sunX - 30 * k, y, 60 * k, 1, C.sky[6][1]);
  skyline(front, -8, w + 10, C.far, { base: h, min: h - f + 22 * k, max: h - f + 58 * k, wMin: 20, wMax: 38, seed: 19, gap: 0.75 });
  // Keep the sun open: only the two towers either side of it stand tall.
  tower(front, Math.round(w * 0.17), f - 54 * k, 30, h, C.far); tower(front, Math.round(w * 0.51), f - 57 * k, 22, h, C.far, { antenna: true });
  skyline(front, -4, w + 10, C.near, { base: h, min: h - f + 4, max: h - f + 26 * k, wMin: 24, wMax: 44, seed: 12, win: C.win, rate: 0.05 });
  roof(front, w, h, f);
  return { back, front };
}

function roof(p: Pix, w: number, h: number, f: number): void {
  const d = C.dark, r = titleRoof(w), x1 = r.x + r.w, low = f + 5, right = f + 14;
  p.rect(0, low, r.x, h - low, d); p.rect(0, low, r.x, 1, C.lowEdge);
  p.rect(x1, right, w - x1, h - right, d); p.rect(x1, right, w - x1, 1, C.lowEdge);
  p.rect(r.x, f, r.w, h - f, d); p.rect(r.x, f, r.w, 2, C.edge);
  for (let x = r.x + 12; x < x1 - 18; x += 30) for (let y = f + 7, n = 0; y < h; y += 17, n++) p.rect(x, y, 16, 8, n > 0 && hash(x + n * 9) > 0.8 ? C.win : C.block);
  // Aerial.
  const ax = Math.round(w * 0.08), at = low - 74;
  p.rect(ax - 1, at, 3, 74, d); p.rect(ax - 18, at, 38, 2, d); p.rect(ax - 12, at + 8, 26, 1, d); p.rect(ax - 3, at + 16, 7, 8, d);
  p.line(ax - 3, at + 22, ax - 13, low, d); p.line(ax + 3, at + 22, ax + 13, low, d);
  for (const y of [38, 54]) p.rect(ax - y / 6, at + y, y / 3 + 1, 1, d);
  for (const x of [-18, -9, 10, 19]) p.rect(ax + x, at - 3, 1, 7, d);
  // Water tower.
  const tx = Math.round(w * 0.915), tt = right - 70;
  p.poly([[tx, tt], [tx + 24, tt + 16], [tx + 24, tt + 18], [tx - 24, tt + 18], [tx - 24, tt + 16]], d);
  p.poly([[tx - 18, tt + 18], [tx + 18, tt + 18], [tx + 15, right], [tx - 15, right]], d);
  p.poly([[tx + 8, tt + 20], [tx + 13, tt + 20], [tx + 11, right], [tx + 7, right]], C.block);
  for (const y of [28, 46]) p.rect(tx - 17, tt + y, 34, 1, C.block);
  // Vents on the near roof.
  p.rect(r.x + 6, f - 9, 10, 9, d); p.rect(r.x + 4, f - 11, 14, 3, d);
}

function drawTear(p: Pix, t: number, w: number, h: number, tear: number): void {
  const k = h / 180, x0 = w * 0.235, span = w * 0.595, y0 = h * 0.27, reach = 15 * k * tear, slope = 13 * k;
  const line = (pts: readonly Pt[], low: boolean): Pt[] => pts.map(([u, v], i) => {
    const edge = i === 0 && !low || u === 1, live = edge ? 0 : Math.sin(t * 2.3 + i * 1.9 + (low ? 2 : 0)) * tear * 1.2;
    // Closed, both lips lie on one jagged line; opening drives them apart.
    const mid = y0 + slope * u + Math.sin(u * 17) * 1.6 * k;
    return [x0 + u * span, mid + (v - u * 0.55) * reach + live];
  });
  const top = line(TOP, false), low = line(LOW, true), all = [...top, ...low], cx = x0 + span * 0.5, cy = y0 + slope;
  for (const r of [96, 66, 38]) p.disc(cx, cy, r * k * (0.35 + 0.65 * tear), GLITCH, 0.16 * Math.min(1, tear * 1.5));
  p.poly(all, VOID);
  if (tear > 0.3) {
    p.poly([top[2], top[3], top[4], top[5], low[2], low[3], low[4], low[5]], VOID_NEAR);
    for (let i = 0; i < 16; i++) {
      const u = 0.24 + hash(i) * 0.5, y = cy - reach * 0.2 + (hash(i + 40) - 0.35) * reach * 0.9;
      if (Math.sin(t * 1.3 + i * 2.1) > -0.5) p.px(x0 + u * span, y, SPARK);
    }
  }
  const stroke = (pts: Pt[], dy: number, c: Color) => { for (let i = 1; i < pts.length; i++) p.line(pts[i - 1][0], pts[i - 1][1] + dy, pts[i][0], pts[i][1] + dy, c); };
  const lip = [top[top.length - 1], ...low, top[0]];
  const heavy = tear > 0.25;
  stroke(top, -1, 0xff40e0); stroke(lip, 1, 0xff40e0);
  if (heavy) { stroke(top, -2, 0xff40e0); stroke(lip, 2, 0xff40e0); }
  stroke(top, 0, SPARK); stroke(lip, 0, SPARK);
}

/**
 * The title's rooftop dusk, filling w x h from the buffer's top-left corner. `tear` opens the sky
 * from 0 (whole) to 1. Lettering and figures go on top; stand figures on `titleFloor(h)`.
 */
export function drawTitleBackdrop(p: Pix, t: number, w: number, h: number, tear: number): void {
  if (!still || still.back.w !== w || still.back.h !== h) still = build(w, h);
  const k = h / 180, f = titleFloor(h);
  for (let y = 0; y < Math.min(h, p.h); y++) p.copyRow(still.back, y, 0, y);
  for (const [x, y, s, n, c] of [[90, 52, 1.6, 100, 0], [-40, 70, 2, 86, 1], [330, 87, 1.4, 130, 2], [260, 47, 1.1, 76, 0]]) cloud(p, drift(x, s, t, w), y * k, n * Math.max(1, k * 0.8), C.clouds[c]);
  const open = Math.max(0, Math.min(1, tear));
  if (open > 0.01) drawTear(p, t, w, h, open);
  birds(p, t, 5, 62 * k, C.bird, 7, w);
  p.blit(still.front, 0, 0);
  for (let i = 0; i < 8; i++) if (lit(t, i, 0.5)) p.rect(Math.round(w * hash(i + 60)), f - 6 - Math.round(hash(i + 70) * 5), 2, 2, C.win);
  const roofX = titleRoof(w).x;
  steam(p, roofX + 11, f - 12, t, C.far.b, 30 * k, 0.35);
  const ax = Math.round(w * 0.08);
  if (Math.sin(t * 1.7) > 0.2) { p.rect(ax - 1, f - 72, 3, 3, 0xff7040); p.glow(ax, f - 71, 8, 0xff7040, 0.14, 2); }
}
