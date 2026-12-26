import type { Solid } from '../../sim/types.ts';
import type { Pix, Color } from '../pix.ts';
import type { Scene } from '../scene.ts';
import { Layers, backdropLayers, birds, crack, drift, cloud, floatingBlock, frozen, hash, inhabited, lamp, lit, modeOf, moltenStone, rubble, sky, skyline, stamp, stars, steam, survivor, teeth, water, type Bands, type Mode, type Tones } from './stagekit.ts';

interface Tint {
  sky: Bands; moon: Color; hill: Color; far: Tones; near: Tones; win: Color; dark: Color; bar: Color;
  edge: Color; ground: Color; mark: Color; plate: Color; stud: Color; cloud: Color; bird: Color;
}
const DUSK: Tint = {
  sky: [[0, 0x16414e], [54, 0x22585f], [100, 0x377470], [146, 0x5e9480], [194, 0x95b48c]],
  moon: 0xfff0b8, hill: 0x5b8a7c, far: { a: 0x2f625f, b: 0x3d7a6b }, near: { a: 0x1c464a, b: 0x28585a }, win: 0xffd070, dark: 0x0a1c26, bar: 0x1f484a,
  edge: 0x74a888, ground: 0x0a1c26, mark: 0x10303a, plate: 0x12303a, stud: 0x1f4a50, cloud: 0x2c666a, bird: 0x0e2c3c,
};
const DAY: Tint = {
  sky: [[0, 0x68a8b0], [54, 0x78b8b8], [100, 0x8cc4b8], [146, 0xa8d0b8], [194, 0xe4eec0]],
  moon: 0xfff4d0, hill: 0x94c4b4, far: { a: 0x70a8a8, b: 0x88bcb0 }, near: { a: 0x38707c, b: 0x488890 }, win: 0xfff0b0, dark: 0x1c4450, bar: 0x5c98a0,
  edge: 0xb4e4c4, ground: 0x143440, mark: 0x2f6065, plate: 0x1f4c58, stud: 0x3c7480, cloud: 0xb0dcd8, bird: 0x2f6065,
};
const FLOOR = 286;
/** Windows that switch on and off, on the near skyline. */
const LIVE_WINDOWS = [[52, 252], [148, 246], [258, 238], [352, 254], [446, 244], [514, 262], [606, 226]] as const;

const layers = new Layers();
let mode: Mode = 'live';

function paintSky(p: Pix, m: Mode): void {
  const c = m === 'calm' ? DAY : DUSK, broken = m === 'crash';
  sky(p, c.sky);
  if (broken) stars(p, 70, 130, 0xb8dcc8);
  p.disc(476, 176, 42, c.moon);
  if (!broken) return;
  crack(p, 476, 176, 42, c.sky[1][1]);
  // Under the yard there is nothing now, only haze.
  p.rect(0, 226, 640, 44, 0x5e9480); p.rect(0, 270, 640, 46, 0x377470);
}

function paintNear(p: Pix, m: Mode): void {
  const c = m === 'calm' ? DAY : DUSK;
  if (m === 'crash') {
    const blocks = [[14, 116, 84], [168, 150, 96], [300, 108, 76], [392, 214, 110], [548, 132, 86], [70, 224, 104], [250, 232, 80]] as const;
    blocks.forEach(([x, y, w], i) => floatingBlock(p, x, y, w, i < 5 ? 0x5e9480 : c.edge, i % 2 ? c.near : c.far, i + 3, c.win));
    return;
  }
  p.poly([[-20, 236], [96, 156], [176, 214], [262, 128], [372, 222], [476, 168], [560, 206], [660, 150], [660, 290], [-20, 290]], c.hill);
  skyline(p, -8, 650, c.far, { base: FLOOR, min: 74, max: 158, wMin: 24, wMax: 44, seed: 21, gap: 0.55 });
  skyline(p, -4, 650, c.near, { base: FLOOR, min: 40, max: 88, wMin: 26, wMax: 50, seed: 8, win: c.win, rate: 0.045 });
  p.rect(0, FLOOR, 640, 14, c.near.a); // seen in the troughs when the ballast is liquid
  for (const [x, y] of LIVE_WINDOWS) p.rect(x, y, 2, 2, c.near.a);
  yardFurniture(p, c);
}

/** What holds the catwalks up, all as one dark plane. */
function yardFurniture(p: Pix, c: Tint): void {
  const post = (x: number, y0: number, y1: number, w = 4) => { p.rect(x, y0, w, y1 - y0, c.dark); p.rect(x + w, y0, 2, y1 - y0, c.bar); };
  post(10, 24, 222, 5); post(236, 24, FLOOR, 5); post(398, 24, FLOOR, 5); post(624, 24, 238, 5);
  for (const [x, y] of [[124, 230], [216, 230], [420, 230], [496, 230]]) post(x, y, FLOOR, 3);
  for (let i = 0; i < 3; i++) { p.line(127, 232 + i * 18, 216, 250 + i * 18, c.bar); p.line(423, 232 + i * 18, 496, 250 + i * 18, c.bar); }
  post(68, 166, 254, 3); post(180, 166, 222, 3); post(452, 182, 222, 3); post(554, 182, 238, 3);
  for (const [x, y] of [[144, 96], [217, 96], [430, 112], [501, 112]]) p.rect(x, 24, 1, y - 24, c.dark);
  // Crane trolley and slings.
  p.rect(304, 24, 32, 6, c.dark); p.line(312, 30, 288, 56, c.dark); p.line(328, 30, 351, 56, c.dark); p.line(314, 30, 300, 56, c.dark); p.line(326, 30, 340, 56, c.dark);
  // Rail signals and a yard lamp.
  for (const x of [276, 376]) { p.rect(x, 244, 2, 42, c.dark); p.rect(x - 3, 236, 8, 16, c.dark); }
  lamp(p, 106, FLOOR, 78, c.dark, c.win); lamp(p, 516, FLOOR, 78, c.dark, c.win);
}

function container(b: Pix, x: number, y: number, w: number, h: number, c: Tones, top: Color, dark: Color): void {
  b.rect(x, y, w, h, c.a);
  for (let i = 5; i < w - 4; i += 6) b.rect(x + i, y + 4, 3, h - 7, c.b);
  b.rect(x, y, 3, h, c.a); b.rect(x + w - 3, y, 3, h, c.b);
  b.rect(x, y, w, 2, top); b.rect(x, y + h - 2, w, 2, dark);
  b.rect(x + w * 0.36, y + 9, 24, 8, c.a); b.rect(x + w * 0.36 + 3, y + 11, 18, 1, top); b.rect(x + w * 0.36 + 3, y + 14, 11, 1, top);
}

const RUST: Tones = { a: 0x8c4228, b: 0xa8542f }, TEAL: Tones = { a: 0x27605c, b: 0x34776c }, OCHRE: Tones = { a: 0x9c6a2c, b: 0xb8823a };
const PALE = (t: Tones): Tones => ({ a: t.a + 0x202020, b: t.b + 0x202020 });

function paintSolid(b: Pix, s: Solid, x: number, y: number, m: Mode, home: boolean): void {
  const c = m === 'calm' ? DAY : DUSK, { w, h } = s, seed = x + y;
  if (y < 4) {
    b.rect(x, y, w, h, c.dark);
    for (let i = Math.floor((w % 24) / 2); i + 24 <= w; i += 24) { b.line(x + i + 1, y + h - 4, x + i + 12, y + 3, c.near.b); b.line(x + i + 12, y + 3, x + i + 23, y + h - 4, c.near.b); }
    b.rect(x, y + h - 2, w, 2, c.edge);
    return;
  }
  if (h > 20 && y < FLOOR - 4) {
    if (y === 238) {
      // Boxcar on its bogies.
      b.rect(x + 4, y + 38, w - 8, 4, c.dark);
      for (const q of [12, 26, w - 32, w - 18]) { b.disc(x + q + 3, y + 43, 5, c.dark); b.rect(x + q + 2, y + 42, 2, 2, c.near.b); }
      const t = m === 'calm' ? PALE(TEAL) : TEAL;
      b.rect(x, y, w, 38, t.a);
      for (let i = 6; i < w - 4; i += 10) b.rect(x + i, y + 4, 1, 31, t.b);
      b.rect(x + 44, y + 4, 40, 32, t.b); b.rect(x + 63, y + 4, 2, 32, t.a); b.rect(x + 58, y + 18, 3, 5, c.edge);
      b.rect(x + 8, y + 10, 22, 2, c.edge); b.rect(x + 8, y + 15, 14, 2, c.edge);
      b.rect(x, y, w, 2, c.edge); b.rect(x, y + 36, w, 2, c.dark);
    } else {
      const t = y === 254 ? TEAL : y === 222 ? RUST : OCHRE;
      container(b, x, y, w, h, m === 'calm' ? PALE(t) : t, y === 254 ? c.edge : 0xdb935c, c.dark);
    }
    if (m === 'crash') teeth(b, x, y + h, w, c.dark, seed);
    return;
  }
  if (s.kind === 'oneway') {
    // Catwalk: lit deck, lattice web, thin lower chord that is itself a floor when gravity flips.
    b.rect(x, y, w, h, c.dark); b.rect(x, y, w, 2, c.edge); b.rect(x, y + h - 1, w, 1, c.near.b);
    for (let i = 3; i < w - 4; i += 8) b.line(x + i, y + 6, x + i + 4, y + 3, c.near.b);
    if (m === 'crash') teeth(b, x, y + h, w, c.dark, seed);
    return;
  }
  const metal = s.mat === 'metal';
  if (s.island && m !== 'calm') {
    rubble(b, x, y, w, h, { a: c.ground, b: 0x12303a }, seed);
    if (home && w > 70 && hash(seed) > 0.35) { survivor(b, x + 12, y, { a: c.dark, b: 0x163a42 }, c.win, 0x163a42, seed); lamp(b, x + w - 14, y, 38, c.dark, c.win); }
  } else b.rect(x, y, w, h, metal ? c.plate : c.ground);
  if (metal) {
    const deep = s.island && m !== 'calm' ? 8 : Math.min(h, 30);
    for (let r = 0; r * 5 + 5 < deep; r++) for (let i = 4 + (r % 2) * 5; i < w - 6; i += 10) b.rect(x + i, y + 5 + r * 5, 3, 1, c.stud);
    for (let i = 0; i < 3; i++) for (const e of [x + i * 8, x + w - 20 + i * 8]) b.rect(e, y + 2, 4, 3, 0xc8913c);
    b.rect(x, y, w, 2, m === 'calm' ? 0xd4f4d8 : 0xa8d0a8);
  } else {
    if (!s.island || m === 'calm') {
      for (let i = 8 - (((x % 26) + 26) % 26); i < w; i += 26) if (i > 0) b.rect(x + i, y + 4, Math.min(18, w - i), 5, c.mark);
      for (let i = 0; i < w / 5; i++) b.rect(x + hash(seed + i) * (w - 3), y + 13 + hash(seed + i * 3 + 1) * 14, 2, 1, c.mark);
    } else for (let i = 8; i < w - 20; i += 26) b.rect(x + i, y + 4, 18, 4, c.mark);
    b.rect(x, y, w, 2, c.edge);
  }
}

export const yard: Scene = {
  rim: 0xffe9b8,
  backdrop(p, w, t, calm) {
    // solid() is always called after this for the same view, so it can share the mode.
    mode = modeOf(w, calm);
    const m = mode, c = calm ? DAY : DUSK;
    backdropLayers(p, layers, m, 40, 130, (b) => paintSky(b, m), (b) => paintNear(b, m), () => {
      for (const [x, y, s, n] of [[60, 74, 3, 130], [420, 52, 2, 170], [250, 90, 4, 96]]) cloud(p, drift(x, s, t), y, n, c.cloud);
      birds(p, t, 7, 66, c.bird);
    });
    if (m === 'crash') return;
    LIVE_WINDOWS.forEach(([x, y], i) => { if (lit(t, i)) p.rect(x, y, 2, 2, c.win); });
    for (const x of [106, 516]) p.glow(x, 209, 26, c.win, 0.07);
    const green = Math.floor(t / 7) % 2 === 0;
    p.rect(275, green ? 246 : 239, 4, 4, green ? 0x6ad88c : 0xe86a40); p.rect(375, green ? 239 : 246, 4, 4, green ? 0xe86a40 : 0x6ad88c);
    steam(p, 196, 284, t, 0x9cc4ac, 40, 0.22);
    p.rect(12, 30, 3, 3, Math.sin(t * 1.6) > 0 ? 0xe86a40 : 0x5c3430); p.rect(626, 30, 3, 3, Math.sin(t * 1.6) > 0 ? 0xe86a40 : 0x5c3430);
  },
  solid(p, s, kind, w, t) {
    if (kind === 'liquid') {
      if (s.mat === 'water') water(p, s, t, { body: 0x1f5660, top: 0x74a888, glint: 0x5e9480 }); else moltenStone(p, s, t, 0x12303a, 0x377470);
      return;
    }
    if (s.mat === 'water') { frozen(p, s); return; }
    const m = mode;
    const home = inhabited(s, w);
    stamp(p, layers, `${m}${s.island ? 'i' : ''}${home ? 'h' : ''}`, s, (b, x, y) => paintSolid(b, s, x, y, m, home));
  },
};
