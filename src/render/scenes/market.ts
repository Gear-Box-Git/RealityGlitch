import type { Solid } from '../../sim/types.ts';
import type { Pix, Color } from '../pix.ts';
import type { Scene } from '../scene.ts';
import { Layers, backdropLayers, birds, cloud, crack, drift, floatingBlock, frozen, hash, inhabited, lamp, lit, modeOf, moltenStone, rubble, sky, skyline, stamp, stars, steam, survivor, teeth, tower, water, type Bands, type Mode, type Tones } from './stagekit.ts';

interface Tint {
  sky: Bands; sun: Color; far: Tones; mid: Tones; wall: Tones; cap: Color; pane: Color; door: Color; win: Color; post: Color; light: Color;
  edge: Color; ground: Color; mark: Color; red: Color; cream: Color; wood: Tones; cloud: Color; bird: Color;
}
const DUSK: Tint = {
  sky: [[0, 0x3c1c3c], [34, 0x602c44], [84, 0x8c4048], [130, 0xc0603c], [178, 0xe88c40]],
  sun: 0xfff0b0, far: { a: 0xc06448, b: 0xd87c50 }, mid: { a: 0x7c3848, b: 0x98484c }, wall: { a: 0x38182c, b: 0x502438 }, cap: 0x5c2c3c, pane: 0x24101f, door: 0x180a18, win: 0xffc868, post: 0x180a18, light: 0xffe0b0,
  edge: 0xe88c40, ground: 0x180a18, mark: 0x502438, red: 0xc84c40, cream: 0xffe0b0, wood: { a: 0x5a2c24, b: 0x7c4230 }, cloud: 0x74384a, bird: 0x502438,
};
const DAY: Tint = {
  sky: [[0, 0x7cb4c4], [34, 0x90c4cc], [84, 0xaed4cc], [130, 0xd4e4c8], [178, 0xf4ecc4]],
  sun: 0xfffbe0, far: { a: 0xc8c4ac, b: 0xdcd4b4 }, mid: { a: 0xb08c7c, b: 0xc4a08c }, wall: { a: 0x8c5c54, b: 0xa47060 }, cap: 0xb88470, pane: 0x5c4450, door: 0x4a3038, win: 0xffeeb0, post: 0x4a3038, light: 0xfff4d8,
  edge: 0xf4c078, ground: 0x4a3440, mark: 0x7c5c60, red: 0xdc6450, cream: 0xfff4dc, wood: { a: 0x94603c, b: 0xb4784c }, cloud: 0xe4f0e4, bird: 0x5c7c88,
};
const FLOOR = 286;
/** x, y of double windows; some of them change through the evening. */
const PANES = [
  [8, 188], [38, 188], [98, 188], [126, 188], [250, 178], [280, 178], [340, 178], [374, 178],
  [492, 162], [522, 162], [552, 162], [582, 162], [612, 162], [492, 196], [522, 196], [644, 196],
] as const;
const LAMPS = [176, 464] as const;

const layers = new Layers();
let mode: Mode = 'live';

const pane = (p: Pix, x: number, y: number, c: Color) => { p.rect(x, y, 5, 14, c); p.rect(x + 6, y, 5, 14, c); };

/** A shop front from roof to street. The roof itself is a solid and is drawn with the terrain. */
function shop(p: Pix, x: number, roof: number, w: number, c: Tint, doors: readonly number[]): void {
  const side = 13;
  p.rect(x, roof + 6, w, FLOOR - roof - 6, c.wall.a); p.rect(x + w - side, roof + 6, side, FLOOR - roof - 6, c.wall.b);
  p.rect(x, roof + 6, w, 3, c.pane);
  for (const d of doors) { p.rect(x + d, FLOOR - 32, 18, 32, c.door); p.rect(x + d + 14, FLOOR - 17, 2, 2, c.win); }
}
function shopWindow(p: Pix, x: number, w: number, c: Tint, seed: number): void {
  p.rect(x, FLOOR - 32, w, 24, c.win); p.rect(x, FLOOR - 32, w, 2, c.wall.b);
  for (let i = 0; i < w - 7; i += 8) { const h = 4 + Math.round(hash(seed + i) * 7); p.rect(x + 3 + i, FLOOR - 8 - h, 5, h, i % 3 ? c.wall.b : c.red); }
  p.rect(x + Math.round(w / 2), FLOOR - 32, 1, 24, c.wall.a); p.rect(x - 1, FLOOR - 8, w + 2, 2, c.cap);
}

function paintSky(p: Pix, m: Mode): void {
  const c = m === 'calm' ? DAY : DUSK;
  sky(p, c.sky);
  if (m !== 'crash') { p.disc(212, 142, 36, c.sun); return; }
  stars(p, 80, 120, 0xffd8b0);
  p.disc(226, 150, 44, c.sun); crack(p, 226, 150, 44, c.sky[2][1]);
  p.rect(0, 250, 640, 66, 0xc0603c); p.rect(0, 284, 640, 32, 0x8c4048);
}

function paintNear(p: Pix, m: Mode): void {
  const c = m === 'calm' ? DAY : DUSK;
  if (m === 'crash') {
    const blocks = [[20, 104, 92], [150, 214, 100], [330, 122, 84], [452, 168, 96], [560, 98, 78], [24, 226, 88], [350, 230, 104]] as const;
    blocks.forEach(([x, y, w], i) => floatingBlock(p, x, y, w, c.edge, i % 2 ? c.mid : { a: 0xa04c44, b: 0xb85c48 }, i + 5, c.win));
    return;
  }
  // Far towers repeat like a stage flat, as in the concept.
  for (let i = 0; i < 6; i++) {
    const x = i * 120 - 22;
    tower(p, x, 122, 26, FLOOR, c.far, { antenna: true }); tower(p, x + 24, 118, 14, FLOOR, c.far);
    tower(p, x + 66, 104 + (i % 2) * 12, 24, FLOOR, c.far); tower(p, x + 52, 146, 16, FLOOR, c.far); tower(p, x + 100, 154, 16, FLOOR, c.far, { antenna: i % 2 > 0 });
  }
  skyline(p, -10, 650, c.mid, { base: FLOOR, min: 76, max: 126, wMin: 40, wMax: 66, seed: 14, win: c.win, rate: 0.045 });
  shop(p, -20, 172, 164, c, [10 + 20, 142]);
  shop(p, 244, 162, 152, c, [68]);
  shop(p, 486, 150, 174, c, [92]);
  p.rect(0, FLOOR, 640, 14, c.wall.a); // seen in the troughs when the road is liquid
  for (const [x, y] of PANES) pane(p, x, y, c.pane);
  shopWindow(p, 40, 70, c, 3); shopWindow(p, 492, 70, c, 9); shopWindow(p, 256, 44, c, 5); shopWindow(p, 340, 44, c, 7); shopWindow(p, 606, 28, c, 2);
  // Balcony ladder.
  for (const x of [600, 609]) p.rect(x, 158, 1, 76, c.post);
  for (let y = 161; y < 234; y += 5) p.rect(600, y, 10, 1, c.post);
  // Billboard frames, laundry posts, tram poles.
  for (const x of [56, 126]) { p.rect(x, 116, 2, 56, c.post); }
  for (const x of [518, 588]) p.rect(x, 98, 2, 52, c.post);
  p.rect(50, 118, 84, 34, c.wall.a); p.rect(53, 121, 78, 28, c.mid.a); p.disc(76, 135, 9, c.sun); p.rect(94, 127, 30, 3, c.cream); p.rect(94, 133, 22, 2, c.cream); p.rect(94, 138, 26, 2, c.edge);
  p.rect(512, 100, 84, 34, c.wall.a); p.rect(515, 103, 78, 28, c.red); p.rect(521, 108, 34, 4, c.cream); p.rect(521, 115, 24, 2, c.cream); p.rect(566, 106, 18, 22, c.cream); p.rect(570, 110, 10, 14, c.red);
  for (const x of [274, 364]) p.rect(x, 108, 2, 54, c.post);
  for (const x of [LAMPS[0], LAMPS[1]]) { p.rect(x - 1, 52, 3, FLOOR - 52, c.post); p.line(x, 66, x < 320 ? x + 40 : x - 40, 52, c.post); }
  // Tram wires, sagging between the arms.
  for (let x = 0; x < 640; x++) { const k = ((x + 144) % 288) / 288; p.px(x, 53 + Math.round(20 * k * (1 - k)), c.post); }
  for (const x of LAMPS) lamp(p, x, FLOOR, 76, c.post, c.light);
  // Stall frames and goods.
  for (const [x, k] of [[194, 1], [362, 2]]) {
    for (const q of [2, 80]) p.rect(x + q, 234, 2, 48, c.post);
    p.rect(x + 14, 262, 58, 20, c.wood.a); p.rect(x + 14, 262, 58, 2, c.wood.b);
    for (let i = 0; i < 6; i++) { const g = [0xe0913a, 0xc84c40, 0x6c9450][(i + k) % 3]; for (let j = 0; j < 3; j++) p.rect(x + 17 + i * 9 + (j === 2 ? 2 : j * 4), j === 2 ? 256 : 259, 3, 3, g); }
    for (let i = 0; i < 58; i += 10) p.rect(x + 14 + i, 266, 5, 12, c.red);
  }
}

/** Cloth roof, wider at the bottom, striped, with a scalloped hem below the part that carries weight. */
function awning(b: Pix, x: number, y: number, w: number, h: number, c: Tint, hem: number): void {
  for (let j = 0; j < h + 2; j++) { const o = Math.round((1 - j / (h + 1)) * 4); b.rect(x + o, y + j, w - o * 2, 1, c.red); }
  const n = Math.floor(w / 22) * 2 + 1, sw = w / n;
  for (let i = 1; i < n; i += 2) {
    const x0 = Math.round(x + i * sw), x1 = Math.round(x + (i + 1) * sw);
    b.rect(x0, y, x1 - x0, h + 2, c.cream);
  }
  for (let i = 0; i < n; i++) { const x0 = Math.round(x + i * sw), x1 = Math.round(x + (i + 1) * sw), k = i % 2 ? c.cream : c.red; b.rect(x0, y + h + 2, x1 - x0, hem - 1, k); b.rect(x0 + 2, y + h + 1 + hem, x1 - x0 - 4, 1, k); }
  b.rect(x + 4, y, w - 8, 1, c.cream); b.rect(x, y + h + 1, w, 1, 0x9c3434);
}

function paintSolid(b: Pix, s: Solid, x: number, y: number, m: Mode, home: boolean): void {
  const c = m === 'calm' ? DAY : DUSK, { w, h } = s, seed = x + y, torn = m === 'crash';
  if (s.kind === 'oneway') {
    if (s.mat === 'wood' && y > 200) awning(b, x, y, w, h, c, 3);
    else if (s.mat === 'wood') {
      // Laundry plank.
      b.rect(x, y, w, h, c.wood.a); b.rect(x, y, w, 2, c.edge); b.rect(x, y + 5, w, 1, c.wood.b);
      for (let i = 14; i < w; i += 22) b.rect(x + i, y + 2, 1, h - 2, c.door);
    } else if (s.mat === 'stone') {
      // Tiled parapet: the pale joints mark it as stone, which will melt.
      b.rect(x, y, w, h, c.cap); b.rect(x, y, w, 2, 0xb0584c + (m === 'calm' ? 0x303030 : 0));
      for (let i = 6; i < w; i += 12) b.rect(x + i, y + 2, 1, 4, c.wall.a);
      b.rect(x, y + h - 2, w, 2, c.wall.b);
    } else {
      b.rect(x, y, w, h, c.post); b.rect(x, y, w, 2, y < 60 ? c.wall.b : c.edge); b.rect(x, y + h - 1, w, 1, c.wall.b);
      if (h > 6) for (let i = 2; i < w - 2; i += 5) b.rect(x + i, y + 3, 2, h - 4, c.wall.b);
    }
    if (torn) teeth(b, x, y + h + (s.mat === 'wood' && y > 200 ? 5 : 0), w, s.mat === 'wood' ? c.wood.a : c.wall.a, seed);
    return;
  }
  if (y > 270 && y < FLOOR) { b.rect(x, y, w, 2, c.wood.b); b.rect(x, y + 2, w, h - 2, c.door); for (let i = 0; i < w; i += 14) b.rect(x + i, y + 2, 5, h - 2, c.wood.a); return; }
  const deck = s.mat === 'wood';
  if (s.island && m !== 'calm') {
    rubble(b, x, y, w, h, { a: c.ground, b: 0x2c1424 }, seed);
    if (home && w > 70) { survivor(b, x + 10, y, { a: 0x24101f, b: c.wall.a }, c.win, c.wall.b, seed); lamp(b, x + w - 14, y, 40, c.post, c.light); }
  } else b.rect(x, y, w, h, c.ground);
  if (deck) {
    b.rect(x, y + 2, w, 9, c.wood.a);
    for (let i = 0; i < w; i += 12) { b.rect(x + i, y + 2, 1, 9, c.door); b.rect(x + i + 5, y + 4 + (i % 5), 4, 1, c.wood.b); }
    b.rect(x, y + 11, w, 1, c.wood.b);
  } else {
    for (let i = 20 - (((x % 40) + 40) % 40); i < w - 4; i += 40) if (i > 2) b.rect(x + i, y + 6, Math.min(20, w - i - 4), 2, c.mark);
    if (!s.island || m === 'calm') for (let r = 0; r < 3; r++) for (let i = (r % 2) * 7; i < w - 8; i += 14) if (hash(seed + r * 40 + i) > 0.45) b.rect(x + i, y + 14 + r * 6, 9, 1, 0x2c1424 + (m === 'calm' ? 0x302830 : 0));
  }
  b.rect(x, y, w, 2, c.edge);
}

/** The street's resident. He pecks, looks up, and walks off again. */
function pigeon(p: Pix, x: number, y: number, dir: number, t: number, walking: boolean): void {
  const r = (dx: number, dy: number, w: number, h: number, c: Color) => p.rect(dir > 0 ? x + dx : x - dx - w, y + dy, w, h, c);
  const peck = !walking && Math.sin(t * 2.3) > 0.5 ? 4 : 0, step = walking ? Math.floor(t * 7) % 2 : 0;
  r(-2 - step, -3, 1, 3, 0xb85040); r(1 + step, -3, 1, 3, 0xb85040);
  r(-8, -6, 3, 1, 0x7c708c); r(-6, -8, 11, 4, 0x7c708c); r(-5, -9, 8, 1, 0x7c708c); r(-4, -7, 6, 2, 0x544c64); r(-4, -4, 7, 1, 0x7c708c);
  r(3, -11 + peck, 3, 5, 0x4c8070); r(3, -13 + peck, 4, 3, 0x7c708c); r(5, -12 + peck, 1, 1, 0xff9c38); r(7, -12 + peck, 2, 1, 0xe0a848);
}

export const market: Scene = {
  rim: 0xffd9a0,
  backdrop(p, w, t, calm) {
    // solid() is always called after this for the same view, so it can share the mode.
    mode = modeOf(w, calm);
    const m = mode, c = calm ? DAY : DUSK;
    backdropLayers(p, layers, m, 14, 122, (b) => paintSky(b, m), (b) => paintNear(b, m), () => {
      for (const [x, y, s, n] of [[30, 26, 2, 150], [330, 40, 3, 190], [560, 22, 2.5, 120]]) cloud(p, drift(x, s, t), y, n, c.cloud);
      birds(p, t, 5, 58, c.bird, 11);
    });
    if (m === 'crash') return;
    PANES.forEach(([x, y], i) => { if (lit(t, i, 0.42)) pane(p, x, y, c.win); });
    for (const x of LAMPS) p.glow(x, 211, 34, c.win, 0.09);
    // Lanterns under the laundry plank and shirts drying on the line.
    for (let i = 0; i < 5; i++) {
      const x = 286 + i * 17 + Math.sin(t * 1.3 + i) * 1.5, s = i % 2;
      if (s) { p.rect(x - 1, 108, 1, 5, c.post); p.glow(x, 117, 10, c.win, 0.1, 2); p.rect(x - 3, 113, 6, 7, 0xf0a040); p.rect(x - 2, 115, 4, 3, c.cream); }
      else { const sway = Math.round(Math.sin(t * 1.1 + i * 2)); const k = [0x5c7894, c.cream, 0x6c9450][i / 2 | 0]; p.rect(x - 5, 109, 10, 4, k); p.rect(x - 3 + sway * 0.5, 113, 6, 8, k); }
    }
    steam(p, 236, 255, t, c.cream, 26, 0.2); steam(p, 628, 148, t + 3, c.cream, 34, 0.18);
    const cyc = t % 24, walk = cyc % 6 < 2.5, leg = Math.floor(cyc / 6), k = Math.min(1, (cyc % 6) / 2.5), stops = [120, 146, 132, 96, 120];
    pigeon(p, stops[leg] + (stops[leg + 1] - stops[leg]) * k, 286, stops[leg + 1] > stops[leg] ? 1 : -1, t, walk);
  },
  solid(p, s, kind, w, t) {
    if (kind === 'liquid') {
      if (s.mat === 'water') water(p, s, t, { body: 0x502438, top: 0xe88c40, glint: 0xc0603c }); else moltenStone(p, s, t, 0x2c1430, 0x74406c);
      return;
    }
    if (s.mat === 'water') { frozen(p, s); return; }
    const m = mode;
    const home = inhabited(s, w);
    stamp(p, layers, `${m}${s.island ? 'i' : ''}${home ? 'h' : ''}`, s, (b, x, y) => paintSolid(b, s, x, y, m, home));
  },
};
