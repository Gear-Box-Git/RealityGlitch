import type { Solid } from '../../sim/types.ts';
import type { Pix, Color } from '../pix.ts';
import type { Scene } from '../scene.ts';
import { Layers, backdropLayers, birds, cloud, crack, drift, floatingBlock, frozen, hash, inhabited, lit, modeOf, moltenStone, rubble, sky, skyline, stamp, stars, steam, survivor, teeth, water, type Bands, type Mode, type Tones, type WaterTones } from './stagekit.ts';

export interface RoofTint {
  sky: Bands; sun: Color; far: Tones; near: Tones; deep: Tones; win: Color; dark: Color; block: Color; edge: Color; lowEdge: Color; line: Color;
  clouds: readonly [Color, Color, Color]; bird: Color; water: WaterTones;
}
export const ROOF_DUSK: RoofTint = {
  sky: [[0, 0x181c44], [22, 0x2c2454], [60, 0x542c60], [100, 0x8c3c60], [140, 0xc85854], [180, 0xf08848], [216, 0xffb850]],
  sun: 0xfff0b0, far: { a: 0x8c4464, b: 0xb05860 }, near: { a: 0x4c2850, b: 0x6c3458 }, deep: { a: 0x30183c, b: 0x442048 }, win: 0xffc868, dark: 0x120c20, block: 0x1c142c, edge: 0xe08951, lowEdge: 0xa04b45, line: 0x342040,
  clouds: [0x8c3c60, 0xc85854, 0xf08848], bird: 0x342040, water: { body: 0x2c4c74, top: 0xf0a860, glint: 0x6c7ca0 },
};
const ROOF_DAY: RoofTint = {
  sky: [[0, 0x6ca4c8], [22, 0x7cb4d0], [60, 0x94c4d4], [100, 0xb0d4d4], [140, 0xcce0d0], [180, 0xe4e8cc], [216, 0xf8f0cc]],
  sun: 0xfffbe4, far: { a: 0x9cb8c0, b: 0xb4ccc8 }, near: { a: 0x688ca0, b: 0x7ca0ac }, deep: { a: 0x4c6c84, b: 0x5c7c90 }, win: 0xfff4c4, dark: 0x2c3c54, block: 0x3c5068, edge: 0xf4d8a0, lowEdge: 0xc8a888, line: 0x4c6478,
  clouds: [0xdcecec, 0xf0f4e8, 0xfffbec], bird: 0x4c6478, water: { body: 0x3c94b4, top: 0xd8f8f4, glint: 0x8cd0dc },
};
const LIVE_WINDOWS = [[146, 252], [152, 252], [150, 288], [390, 262], [396, 270], [404, 262], [534, 256], [540, 280], [536, 298]] as const;

const layers = new Layers();
let mode: Mode = 'live';

function paintSky(p: Pix, m: Mode): void {
  const c = m === 'calm' ? ROOF_DAY : ROOF_DUSK;
  sky(p, c.sky);
  if (m !== 'crash') {
    p.disc(388, 214, 52, c.sun);
    for (const y of [226, 238]) p.rect(338, y, 100, 1, c.sky[6][1]);
    return;
  }
  stars(p, 100, 150, 0xffdcd0);
  p.disc(388, 190, 52, c.sun); crack(p, 388, 190, 52, c.sky[2][1]);
  p.rect(0, 250, 640, 66, 0xf08848); p.rect(0, 282, 640, 34, 0xc85854);
}

function paintNear(p: Pix, m: Mode): void {
  const c = m === 'calm' ? ROOF_DAY : ROOF_DUSK;
  if (m === 'crash') {
    const blocks = [[8, 124, 96], [150, 176, 90], [262, 96, 84], [470, 150, 100], [558, 90, 74], [118, 244, 88], [300, 252, 96], [548, 244, 84]] as const;
    blocks.forEach(([x, y, w], i) => floatingBlock(p, x, y, w, c.edge, i < 5 ? c.far : c.near, i + 2, c.win));
    return;
  }
  // The city falls away below roof level, so the gaps look down into it.
  skyline(p, -6, 650, c.far, { base: 316, min: 96, max: 196, wMin: 26, wMax: 46, seed: 33, gap: 0.7 });
  skyline(p, -4, 650, c.near, { base: 316, min: 52, max: 104, wMin: 28, wMax: 54, seed: 47, win: c.win, rate: 0.05 });
  skyline(p, -9, 650, c.deep, { base: 316, min: 12, max: 40, wMin: 20, wMax: 40, seed: 5, win: c.win, rate: 0.14 });
  for (const [x, y] of LIVE_WINDOWS) p.rect(x, y, 2, 2, c.near.a);
  furniture(p, c);
}

function furniture(p: Pix, c: RoofTint): void {
  const d = c.dark, post = (x: number, y0: number, y1: number, w = 2) => p.rect(x, y0, w, y1 - y0, d);
  // Aerial: mast, guys and rungs, with the two platforms as its arms.
  post(70, 104, 262, 5); p.line(68, 206, 48, 262, d); p.line(77, 206, 96, 262, d); p.line(64, 142, 58, 198, d); p.line(80, 142, 86, 198, d);
  for (const y of [222, 240]) p.line(62 - (y - 222) / 3, y, 83 + (y - 222) / 3, y, d);
  p.rect(48, 112, 48, 2, d); p.rect(56, 120, 34, 1, d); for (const x of [48, 57, 86, 95]) p.rect(x, 108, 1, 9, d);
  p.disc(100, 184, 6, d); p.rect(100, 190, 2, 8, d);
  // Laundry deck and its line.
  for (const x of [200, 283]) { post(x, 230, 286); post(x, 192, 222); }
  for (let x = 201; x < 284; x++) { const k = (x - 201) / 83; p.px(x, 194 + Math.round(14 * k * (1 - k)), d); }
  // Bracing for the solar deck, which leans out from the next roof.
  p.line(196, 168, 202, 194, d); p.line(150, 168, 201, 222, d); p.rect(136, 152, 56, 2, d); p.line(138, 160, 146, 152, d); p.line(180, 160, 188, 152, d);
  // Billboard walk: two legs down to the steel deck.
  for (const x of [328, 364]) post(x, 176, 286, 3);
  p.line(330, 200, 365, 236, d); p.line(365, 200, 330, 236, d); p.line(330, 240, 365, 276, d); p.line(365, 240, 330, 276, d);
  // High sign over the laundry deck and the antenna farm on the stair hut.
  for (const x of [222, 288]) post(x, 116, 222); p.rect(228, 118, 56, 30, d); p.rect(231, 121, 50, 24, c.near.a);
  p.disc(246, 133, 8, c.edge); p.rect(259, 127, 18, 3, c.win); p.rect(259, 133, 12, 2, c.edge); p.rect(259, 138, 16, 2, c.edge);
  for (const x of [474, 508]) post(x, 116, 206); p.line(475, 130, 508, 168, d); p.line(508, 130, 475, 168, d); p.line(475, 168, 508, 204, d);
  // Water tower.
  p.poly([[564, 166], [626, 166], [634, 174], [556, 174]], d);
  p.poly([[570, 174], [620, 174], [617, 222], [573, 222]], d); p.poly([[608, 174], [614, 174], [611, 222], [606, 222]], c.block);
  for (const y of [186, 204]) p.rect(568, y, 54, 1, c.block);
  p.rect(593, 148, 4, 10, d); p.rect(590, 147, 10, 2, d);
  for (const x of [554, 630]) post(x, 230, 288, 3); post(592, 230, 286, 5); p.line(556, 232, 592, 284, d); p.line(631, 232, 597, 284, d);
  // Chimneys and vents along the roof lines.
  p.rect(108, 244, 12, 18, d); p.rect(106, 242, 16, 3, d); p.rect(178, 272, 14, 14, d); p.rect(176, 270, 18, 3, d); p.rect(430, 240, 9, 14, d); p.rect(428, 238, 13, 3, d);
  for (let i = 0; i < 5; i++) p.rect(180, 275 + i * 2, 10, 1, c.block);
}

function paintSolid(b: Pix, s: Solid, x: number, y: number, m: Mode, home: boolean): void {
  const c = m === 'calm' ? ROOF_DAY : ROOF_DUSK, { w, h } = s, seed = x + y, torn = m === 'crash';
  if (s.kind === 'oneway') {
    if (y < 60) {
      // Survey drone; its rotors are animated.
      b.rect(x + 8, y + 1, w - 16, h - 1, c.dark); b.rect(x, y + 3, w, 2, c.dark); b.rect(x, y, w, 1, c.edge); b.rect(x + w / 2 - 7, y + h, 14, 3, c.dark); b.rect(x + w / 2 - 2, y + h + 1, 4, 2, 0x8cf0f0);
      return;
    }
    b.rect(x, y, w, h, c.dark); b.rect(x, y, w, 2, s.mat === 'wood' ? c.win : c.edge);
    for (let i = 5; i < w - 3; i += s.mat === 'wood' ? 9 : 6) b.rect(x + i, y + 3, s.mat === 'wood' ? 1 : 3, h - 5, c.line);
    b.rect(x, y + h - 1, w, 1, c.lowEdge);
    if (torn) teeth(b, x, y + h, w, c.dark, seed);
    return;
  }
  if (y < 250) {
    b.rect(x, y, w, h, c.dark); b.rect(x - 2, y, w + 2, 2, c.edge); b.rect(x + 34, y + 15, 16, h - 15, c.block); b.rect(x + 45, y + 31, 2, 2, c.win); b.rect(x + 38, y + 8, 8, 3, c.win); b.rect(x + 6, y + 14, 14, 10, c.block); b.rect(x + 6, y + 18, 14, 1, c.dark);
    if (torn) teeth(b, x, y + h, w, c.dark, seed);
    return;
  }
  if (s.island && m !== 'calm') {
    rubble(b, x, y, w, Math.min(h, 60), { a: c.dark, b: 0x2c1838 }, seed);
    if (home && w > 80) survivor(b, x + 10, y, { a: c.block, b: 0x2c1838 }, c.win, 0x342040, seed);
  } else {
    b.rect(x, y, w, h, c.dark);
    if (s.mat === 'stone') for (let r = 0; r < 4; r++) for (let i = 10; i < w - 16; i += 30) b.rect(x + i, y + 6 + r * 17, 16, 8, r > 0 && hash(seed + r * 9 + i) > 0.78 ? c.win : c.block);
  }
  if (s.mat === 'wood') {
    b.rect(x, y + 2, w, 7, c.near.a); for (let i = 0; i < w; i += 8) b.rect(x + i, y + 2, 1, 7, c.dark); b.rect(x, y + 9, w, 1, c.lowEdge);
  } else if (s.mat === 'metal') {
    for (let i = 3; i < w - 3; i += 6) b.rect(x + i, y + 3, 3, 6, c.line); b.rect(x, y + 11, w, 1, c.lowEdge);
  } else { b.rect(x, y + 2, w, 2, c.lowEdge); }
  b.rect(x, y, w, 2, c.edge);
}

export const rooftop: Scene = {
  rim: 0xffe0a0,
  backdrop(p, w, t, calm) {
    // solid() is always called after this for the same view, so it can share the mode.
    mode = modeOf(w, calm);
    const m = mode, c = calm ? ROOF_DAY : ROOF_DUSK;
    backdropLayers(p, layers, m, 30, 126, (b) => paintSky(b, m), (b) => paintNear(b, m), () => {
      for (const [x, y, s, n, k] of [[90, 82, 2, 180, 0], [470, 72, 3, 140, 0], [10, 116, 2.5, 120, 1], [360, 106, 1.8, 170, 1]]) cloud(p, drift(x, s, t), y, n, c.clouds[k]);
      birds(p, t, 6, 34, c.bird, 8);
    });
    if (m === 'crash') return;
    LIVE_WINDOWS.forEach(([x, y], i) => { if (lit(t, i)) p.rect(x, y, 2, 2, c.win); });
    // Shirts on the laundry line.
    for (let i = 0; i < 4; i++) {
      const x = 211 + i * 17, sway = Math.sin(t * 1.4 + i * 1.3), k = [0xb8685c, 0xd8c4b0, 0x5c6c94, 0xb8685c][i];
      p.rect(x, 196, 10, 4, k); p.rect(x + 2 + sway, 200, 6, 4, k); p.rect(x + 2 + sway * 1.8, 204, 6, 4, k);
    }
    steam(p, 114, 240, t, c.far.b, 40, 0.35); steam(p, 434, 236, t + 5, c.far.b, 34, 0.3);
    const beacon = Math.sin(t * 1.7) > 0.2;
    p.rect(71, 101, 3, 3, beacon ? 0xff7040 : 0x6c3440); if (beacon) p.glow(72, 102, 9, 0xff7040, 0.14, 2);
  },
  solid(p, s, kind, w, t) {
    const c = mode === 'calm' ? ROOF_DAY : ROOF_DUSK;
    if (s.mat === 'water') {
      const depth = Math.min(s.h, 26);
      if (kind === 'liquid') water(p, s, t, c.water, depth); else frozen(p, s, depth);
      if (mode === 'crash') rubble(p, s.x, s.y + depth, s.w, 24, { a: c.dark, b: 0x2c1838 }, 4);
      else p.rect(s.x, s.y + depth, s.w, s.h - depth, c.dark);
      p.rect(s.x, s.y - 4, 3, depth + 4, c.dark); p.rect(s.x, s.y - 4, 3, 1, c.edge);
      return;
    }
    if (kind === 'liquid') { moltenStone(p, s, t, 0x24143c, 0x5c3c78); return; }
    const m = mode;
    const home = inhabited(s, w);
    stamp(p, layers, `${m}${s.island ? 'i' : ''}${home ? 'h' : ''}`, s, (b, x, y) => paintSolid(b, s, x, y, m, home));
    if (s.hy < 60 && !w.over) {
      // Blades too fast to see: a steady blur, never a flicker.
      const k = 10;
      for (const x of [s.x + 6, s.x + s.w - 6]) { p.rect(x, s.y - 3, 1, 5, c.dark); p.rect(x - k, s.y - 4, k * 2, 1, c.far.b); }
    }
  },
};
