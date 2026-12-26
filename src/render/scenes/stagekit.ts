import { WORLD_H, WORLD_W, type Solid } from '../../sim/types.ts';
import type { World } from '../../sim/world.ts';
import { GLITCH, GLITCH_LIGHT } from '../palette.ts';
import { Pix, type Color, type Pt } from '../pix.ts';

/** Shared brushes for the places: cached layers, skylines, broken ground, liquids and small life. */

/** 'live' is the normal evening, 'calm' the day seen inside a Pin, 'crash' the last minute. */
export type Mode = 'live' | 'calm' | 'crash';
export const modeOf = (w: World, calm: boolean): Mode => (calm ? 'calm' : w.crashed ? 'crash' : 'live');

/** Repeatable noise: the same n always gives the same 0..1. */
export const hash = (n: number): number => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

export type Bands = readonly (readonly [number, Color])[];
export interface Tones { a: Color; b: Color; }

/** Pre-drawn pictures, keyed by name. Everything that never moves is drawn once. */
export class Layers {
  private readonly store = new Map<string, Pix>();
  get(key: string, w: number, h: number, ox: number, oy: number, draw: (p: Pix) => void): Pix {
    let b = this.store.get(key);
    if (!b) {
      b = new Pix(w, h);
      b.ox = ox; b.oy = oy;
      draw(b);
      b.seal();
      this.store.set(key, b);
    }
    return b;
  }
  stage(key: string, draw: (p: Pix) => void): Pix { return this.get(key, WORLD_W, WORLD_H, 0, 0, draw); }
}

/** Lay an opaque stage-sized layer under everything. */
export function lay(p: Pix, s: Pix): void {
  const sx = Math.max(0, Math.round(p.ox)), oy = Math.round(p.oy);
  for (let y = 0; y < p.h; y++) if (y + oy >= 0 && y + oy < s.h) p.copyRow(s, y + oy, sx, y);
}

/**
 * A backdrop in two parts, so clouds and birds can pass between them: `behind` fills the sky,
 * `front` draws everything nearer on a clear sheet. Only the front rows that small life can
 * cross (`from`..`to`) are laid down again after it.
 */
export function backdropLayers(p: Pix, l: Layers, key: string, from: number, to: number, behind: (b: Pix) => void, front: (b: Pix) => void, life: () => void): void {
  lay(p, l.stage(key, (b) => { behind(b); front(b); }));
  life();
  p.blit(l.get(`${key}|front`, WORLD_W, to - from, 0, from, front), 0, from);
}

const MARGIN = 24;
/** Islands keep their last house and lamp, unless the Save Point needs the room. */
export const inhabited = (s: Solid, w: World): boolean => s.island && w.save.solidId !== s.id;
/** Draw a solid from its cached picture. `draw` works in world space around the solid's rest position. */
export function stamp(p: Pix, l: Layers, mode: string, s: Solid, draw: (b: Pix, x: number, y: number) => void): void {
  const x = Math.round(s.hx), y = Math.round(s.hy);
  const top = 64; // room above for things that stand on it
  const b = l.get(`${mode}|${x}|${y}|${Math.round(s.w)}|${s.h}`, Math.ceil(s.w) + MARGIN * 2, s.h + top + MARGIN, x - MARGIN, y - top, (q) => draw(q, x, y));
  p.blit(b, s.x - MARGIN, s.y - top);
}

export function sky(p: Pix, bands: Bands, w = WORLD_W, h = WORLD_H): void {
  bands.forEach(([y, c], i) => p.rect(0, y, w, (bands[i + 1]?.[0] ?? h) - y, c));
}

export interface TowerOpts { antenna?: boolean; win?: Color; rate?: number; seed?: number; slant?: number; }
/** One building: a dark face, a lit side on the right, a parapet notch, perhaps a mast and lit windows. */
export function tower(p: Pix, x: number, top: number, w: number, base: number, c: Tones, o: TowerOpts = {}): void {
  const side = Math.max(4, Math.round(w * 0.36)), f = w - side, sl = o.slant ?? 0;
  p.poly([[x, top + sl], [x + f, top], [x + f, base], [x, base]], c.a);
  p.rect(x + f, top, side, base - top, c.b);
  p.rect(x + f - 2, top - 2, side + 1, 2, c.a);
  if (o.antenna) p.rect(x + Math.round(f * 0.4), top - 12 - Math.round(hash(x) * 12), 1, 26, c.a);
  if (o.win === undefined) return;
  const seed = o.seed ?? x;
  for (let r = 0, y = top + 8; y < base - 6; y += 6, r++) for (let i = 0; i * 4 + 5 < f; i++) {
    if (hash(seed + r * 13.3 + i * 7.7) < (o.rate ?? 0.05)) p.rect(x + 3 + i * 4, y, 2, 2, o.win);
  }
}

export interface RowOpts extends TowerOpts { base: number; min: number; max: number; wMin: number; wMax: number; seed: number; gap?: number; }
/** A row of buildings across the stage. */
export function skyline(p: Pix, x0: number, x1: number, c: Tones, o: RowOpts): void {
  let x = x0, n = 0;
  while (x < x1) {
    const r = (k: number) => hash(o.seed + n * 5.1 + k);
    const w = Math.round(o.wMin + r(1) * (o.wMax - o.wMin)), h = o.min + r(2) * (o.max - o.min);
    tower(p, x, Math.round(o.base - h), w, o.base, c, { ...o, antenna: r(3) > 0.6, slant: r(4) > 0.7 ? 3 : 0, seed: o.seed + n * 31 });
    x += w + (r(5) < (o.gap ?? 0) ? Math.round(10 + r(6) * 26) : -2);
    n++;
  }
}

/** Broken rock hanging from a flat top: one to three spikes, the right-hand part catching light. */
export function rubble(p: Pix, x: number, y: number, w: number, depth: number, c: Tones, seed: number): void {
  const cut = x + w * (0.52 + hash(seed) * 0.16), spikes = w > 70 ? 2 : 1;
  const low: Pt[] = [];
  for (let i = 0; i < spikes; i++) {
    const m = x + (w * (i + 0.35 + hash(seed + i) * 0.3)) / spikes, d = depth * (0.8 + hash(seed + 9 + i) * 0.2);
    low.push([m - w * 0.12, y + d * 0.55], [m, y + d]);
    if (i < spikes - 1) low.push([x + (w * (i + 1)) / spikes, y + d * 0.48]);
  }
  const shape: Pt[] = [[x, y], [x, y + depth * 0.16], [x + w * 0.09, y + depth * 0.3], ...low, [x + w * 0.93, y + depth * 0.36], [x + w, y + depth * 0.2], [x + w, y]];
  p.poly(shape, c.a);
  // The lit part is the same outline, cut by a slanted plane.
  const lit = shape.filter(([px, py]) => px > cut && py > y);
  p.poly([[cut, y], [cut - 6, y + depth * 0.38], ...lit, [x + w, y]], c.b);
}

/** A piece of the city, torn loose. */
export function floatingBlock(p: Pix, x: number, y: number, w: number, edge: Color, c: Tones, seed: number, win?: Color): void {
  const n = 3 + Math.floor(hash(seed) * 2), bw = (w - 12) / n;
  for (let i = 0; i < n; i++) {
    const h = 14 + hash(seed + i * 3.3) * 40;
    tower(p, Math.round(x + 5 + i * bw), Math.round(y - h), Math.round(bw - 2), y, c, { win, rate: 0.12, seed: seed + i });
  }
  rubble(p, x, y, w, 30 + w * 0.32, c, seed);
  p.rect(x, y, w, 2, edge);
}

export function stars(p: Pix, n: number, h: number, c: Color, w = WORLD_W, seed = 0): void {
  for (let i = 0; i < n; i++) p.px(hash(seed + i * 1.7) * w, hash(seed + i * 2.9 + 5) * h, c, i % 3 ? 0.55 : 1);
}

/** A crack through a sun or moon, showing the dark behind. */
export function crack(p: Pix, x: number, y: number, r: number, c: Color): void {
  const at = (dx: number, dy: number): Pt => [x + dx * r, y + dy * r];
  p.poly([at(0, -1.05), at(0.32, -1.02), at(0.42, -0.45), at(0.2, 0.02), at(0.44, 0.5), at(0.3, 1.05), at(-0.02, 1.05), at(0.14, 0.52), at(-0.12, 0.05), at(0.16, -0.42)], c);
}

/** Long flat cloud with needle ends, as over the title rooftops. */
export function cloud(p: Pix, x: number, y: number, w: number, c: Color): void {
  p.rect(x, y, w, 1, c);
  p.rect(x + w * 0.11, y - 1, w * 0.74, 2, c);
  p.rect(x + w * 0.19, y - 2, w * 0.52, 4, c);
  p.rect(x + w * 0.36, y - 3, w * 0.24, 6, c);
}
/** Drift with wrap-around. */
export const drift = (x: number, speed: number, t: number, w = WORLD_W, pad = 200): number => ((((x + speed * t) % (w + pad)) + w + pad) % (w + pad)) - pad;

/** Small flock crossing the sky, gliding and beating by turns. */
export function birds(p: Pix, t: number, n: number, y: number, c: Color, speed = 9, w = WORLD_W): void {
  for (let i = 0; i < n; i++) {
    const x = drift(i * 97 + hash(i) * 60, speed * (0.8 + hash(i + 4) * 0.4), t, w, 40), by = y + hash(i + 8) * 46 + Math.sin(t * 0.7 + i) * 3;
    const beat = Math.sin(t * 0.9 + i * 2) > -0.2 ? Math.round(Math.sin(t * 9 + i * 1.7) * 1.4) : 0;
    p.rect(x - 1, by, 3, 1, c); p.rect(x - 3, by - beat, 2, 1, c); p.rect(x + 2, by - beat, 2, 1, c);
    p.px(x - 4, by - beat * 2, c); p.px(x + 4, by - beat * 2, c);
  }
}

/** A window that goes dark or lights up every few seconds. */
export const lit = (t: number, i: number, rate = 0.6): boolean => hash(i * 3.1 + Math.floor(t / (5 + hash(i) * 7) + hash(i + 2) * 9)) < rate;

/** Steam or smoke: a few flat puffs that rise, grow and thin out. */
export function steam(p: Pix, x: number, y: number, t: number, c: Color, h = 34, a = 0.3): void {
  for (let i = 0; i < 4; i++) {
    const k = (t * 0.28 + i / 4) % 1;
    p.disc(x + Math.sin(k * 5 + i * 2) * 3 + k * 7, y - k * h, 2 + k * 5, c, a * (1 - k));
  }
}

const wave = (x: number, t: number) => Math.sin(x * 0.085 + t * 2.1) * 2.4 + Math.sin(x * 0.037 - t * 1.4) * 1.6;

/** Stone gone liquid: slow swell with a glitch-pink edge. Thin slabs sag and drip as well. */
export function moltenStone(p: Pix, s: Solid, t: number, body: Color, dash: Color): void {
  const x0 = Math.round(s.x), n = Math.round(s.w), slab = s.h < 20;
  const bottom = s.y + s.h;
  if (!slab) p.rect(x0, s.y + 6, n, s.h - 6, body);
  if (slab) p.rect(x0, s.y + 6, n, s.h - 4, body);
  // Columns at the same height are drawn as one run.
  for (let i = 0; i < n;) {
    const from = i, y = Math.round(s.y + 1.5 + wave(x0 + i, t));
    do i++; while (i < n && Math.round(s.y + 1.5 + wave(x0 + i, t)) === y);
    p.rect(x0 + from, y, i - from, s.y + 7 - y, body);
    p.rect(x0 + from, y, i - from, 2, GLITCH_LIGHT);
  }
  for (let i = 0; i < n; i += 9) p.rect(x0 + i, s.y + 2 + wave(x0 + i, t), 2, 1, GLITCH);
  if (slab) for (let i = 0; i < n; i += 2) {
    const x = x0 + i, drip = Math.sin(x * 0.21) * 4 + Math.sin(x * 0.07 + t * 1.1) * 4;
    if (drip > 0) p.rect(x, bottom + 2, Math.min(2, n - i), drip, body);
  }
  if (slab) return;
  for (let r = 0, y = s.y + 14; y < Math.min(bottom, WORLD_H) - 2; y += 8, r++) {
    for (let x = 6 + hash(r) * 20; x < n - 22; x += 26 + hash(r * 9 + Math.round(x)) * 26) p.rect(x0 + x + Math.sin(t * 0.8 + r + x) * 3, y, 14, 1, dash);
  }
}

export interface WaterTones { body: Color; top: Color; glint: Color; }
export function water(p: Pix, s: Solid, t: number, c: WaterTones, depth = s.h): void {
  p.rect(s.x, s.y + 1, s.w, depth - 1, c.body);
  for (let x = 0; x < s.w; x += 6) p.rect(s.x + x, s.y + Math.round(Math.sin(x * 0.2 + t * 1.6) * 0.9), Math.min(6, s.w - x), 2, c.top);
  for (let i = 0; i < s.w / 14; i++) {
    const y = s.y + 7 + (i * 7) % Math.max(8, depth - 10), x = (i * 37) % Math.max(8, s.w - 14);
    if (Math.sin(t * 1.1 + i * 2.3) > -0.4) p.rect(s.x + x + 2, y, 6 + (i % 3) * 3, 1, c.glint);
  }
}
/** Water gone solid: pale, flat and cracked. */
export function frozen(p: Pix, s: Solid, depth = s.h): void {
  p.rect(s.x, s.y, s.w, depth, 0x5ca4b8);
  p.rect(s.x, s.y, s.w, Math.min(9, depth), 0x8cc8d0);
  p.rect(s.x, s.y, s.w, 2, 0xe8fff4);
  for (let x = 8; x < s.w - 6; x += 24) {
    p.line(s.x + x, s.y + 2, s.x + x + 5, s.y + 8, 0xe8fff4);
    if (depth > 24) { p.line(s.x + x, s.y + 13, s.x + x + 12, s.y + 18, 0xa8dce0); p.line(s.x + x + 12, s.y + 18, s.x + x + 6, s.y + 25, 0xa8dce0); }
  }
}

/** Street lamp: dark post, flat hood, bright strip. Its halo is drawn live by `lampGlow`. */
export function lamp(p: Pix, x: number, base: number, h: number, post: Color, light: Color): void {
  p.rect(x - 1, base - h, 2, h, post);
  p.rect(x - 7, base - h - 3, 14, 3, post);
  p.rect(x - 5, base - h, 10, 2, light);
}

/** Ragged teeth along the underside of a torn platform. Kept short: feet stand here when gravity flips. */
export function teeth(p: Pix, x: number, y: number, w: number, c: Color, seed: number): void {
  for (let i = 0, at = 0; at < w - 5; i++) {
    const n = Math.min(w - at, 5 + Math.floor(hash(seed + i * 3) * 11));
    if (hash(seed + i) > 0.4) p.poly([[x + at, y], [x + at + n, y], [x + at + n * (0.25 + hash(seed + i * 2) * 0.5), y + 1.5 + n * 0.32]], c);
    at += n;
  }
}

/** A last lit house and a lamp left standing on an island. */
export function survivor(p: Pix, x: number, y: number, c: Tones, win: Color, off: Color, seed: number): void {
  const w = 24, h = 30 + Math.floor(hash(seed) * 3) * 4;
  p.rect(x, y - h, w, h, c.a); p.rect(x + 17, y - h, w - 17, h, c.b);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 2; i++) p.rect(x + 3 + i * 7, y - h + 5 + r * 8, 4, 5, hash(seed + r * 2 + i) > 0.45 ? win : off);
}
