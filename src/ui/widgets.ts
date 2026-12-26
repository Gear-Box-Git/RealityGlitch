import { drawCharacter, type Pose } from '../render/characters.ts';
import { text, textWidth } from '../render/font.ts';
import { CREAM, INK, TEXT_DIM } from '../render/palette.ts';
import type { Color, Pix } from '../render/pix.ts';
import type { CharId } from '../sim/types.ts';
import type { App } from './app.ts';

export const W = 480, H = 270;
/** Height of the letterbox bars in HUD pixels: (270 - 480*316/640) / 2 rounded out. */
export const BAR = 17;
export const PANEL: Color = 0x0f0d1e, PANEL_2: Color = 0x1c1934, AMBER: Color = 0xf2a03c, OFF: Color = 0x6f7a86;

/** Backdrop tones of the four cast panels: top, middle, low, disc. */
export const CAST: Record<CharId, readonly [Color, Color, Color, Color]> = {
  vex: [0x542430, 0x8c3038, 0xc85040, 0xdb886c],
  brick: [0x5c3420, 0x985428, 0xd88838, 0xe5ac67],
  zip: [0x144038, 0x206450, 0x38a070, 0x7dbc8c],
  null: [0x241c50, 0x382c78, 0x5c4cac, 0x9486b4],
};
export const CAST_EMPTY = [0x14182a, 0x1b2137, 0x242c46, 0x2f3956] as const;

/** A figure for menus, facing right. `run` 0..1 sets the stride. */
export function menuPose(char: CharId, t: number, o: Partial<Pose> & { run?: number } = {}): Pose {
  const { run = 0, ...rest } = o;
  return {
    char, facing: 1, spin: 0, scale: 1, vx: 150 * run, vy: 0, grounded: true, wet: false, wall: 0, stride: run ? t * 9.5 : 0,
    carrying: 0, act: -1, actX: 1, actY: 0, stun: 0, t, state: run ? 'menuRun' : 'menuIdle', ...rest,
  };
}
/** Draw a menu figure by its feet. */
export function figure(p: Pix, q: Pose, x: number, feet: number, rim: Color, alpha = 1): void {
  drawCharacter(p, q, x, feet - 22 * q.scale, rim, alpha);
}

export function castPanel(p: Pix, x: number, y: number, w: number, h: number, tones: readonly [Color, Color, Color, Color] | readonly number[], floor: number): void {
  const a = Math.round((floor - y) * 0.36), b = Math.round((floor - y) * 0.72);
  p.rect(x, y, w, a, tones[0]); p.rect(x, y + a, w, b - a, tones[1]); p.rect(x, y + b, w, floor - y - b, tones[2]);
  p.clipRect(x, y, w, h);
  p.disc(x + w / 2, y + (floor - y) * 0.6, Math.min(w * 0.4, (floor - y) * 0.36), tones[3]);
  p.rect(x, floor, w, y + h - floor, 0x0c0a14); p.rect(x, floor, w, 1, 0xe8d8b0);
  p.noClip();
}

/** A key cap or controller button. Returns its width. */
export function cap(p: Pix, label: string, x: number, y: number, o: { face?: Color; ink?: Color } = {}): number {
  const w = capWidth(label);
  p.rect(x + 1, y, w - 2, 11, o.face ?? CREAM); p.rect(x, y + 1, w, 9, o.face ?? CREAM); p.rect(x + 1, y + 10, w - 2, 1, 0xb89a68);
  text(p, label, x + Math.ceil((w - textWidth(label)) / 2), y + 2, o.ink ?? 0x1a1626);
  return w;
}
export const capWidth = (label: string) => Math.max(11, textWidth(label) + 6);

export interface Hint { key: string; label: string; run?: () => void; }
/** Letterbox bars, a title at the top left and button hints along the bottom. */
export function chrome(p: Pix, app: App, title: string, hints: Hint[], right = ''): void {
  p.rect(0, 0, W, BAR, INK); p.rect(0, H - BAR, W, BAR, INK);
  text(p, title, 10, 5, CREAM, { gap: 2 });
  if (right) text(p, right, W - 10, 5, TEXT_DIM, { align: 'r' });
  let x = 10;
  for (const h of hints) {
    const x0 = x;
    x += cap(p, h.key, x, H - BAR + 3) + 4;
    text(p, h.label, x, H - BAR + 5, TEXT_DIM); x += textWidth(h.label) + 14;
    if (h.run) app.hot(x0 - 3, H - BAR, x - x0 - 6, BAR, h.run);
  }
}
export function okBack(app: App, ok: string | null, back: string | null): Hint[] {
  const d = app.hub.last, r: Hint[] = [];
  if (ok) r.push({ key: app.hub.navLabel(d, 'ok'), label: ok, run: () => app.fake('ok') });
  if (back) r.push({ key: app.hub.navLabel(d, 'back'), label: back, run: () => app.fake('back') });
  return r;
}

export interface Row {
  label: string;
  value?: () => string;
  /** 0..10 bar. */
  level?: () => number;
  ok?: () => void;
  /** Left and right. */
  step?: (d: 1 | -1) => void;
  gap?: number;
}
/** A vertical list that works with any device and the mouse. */
export class List {
  at = 0;
  constructor(public rows: Row[]) {}
  nav(app: App, k: string): boolean {
    const r = this.rows[this.at];
    if (k === 'up' || k === 'down') { this.at = (this.at + (k === 'up' ? this.rows.length - 1 : 1)) % this.rows.length; app.audio.ui('move'); return true; }
    if ((k === 'left' || k === 'right') && r.step) { r.step(k === 'left' ? -1 : 1); app.audio.ui('move'); return true; }
    if (k === 'ok') { app.audio.ui('ok'); if (r.ok) r.ok(); else r.step?.(1); return true; }
    return false;
  }
  draw(p: Pix, app: App, x: number, y: number, w: number, o: { rowH?: number; scale?: number } = {}): void {
    const rh = o.rowH ?? 17, k = o.scale ?? 1, pad = Math.floor((rh - 7 * k) / 2);
    this.rows.forEach((r, i) => {
      y += r.gap ?? 0;
      const on = i === this.at, ink = on ? 0x1a1626 : CREAM, vx = x + w - 8, y0 = y;
      if (on) { p.rect(x, y, w, rh, CREAM); p.rect(x, y, 3, rh, AMBER); }
      text(p, r.label, x + 10, y + pad, ink, { scale: k });
      app.hot(x, y, w, rh, () => { app.audio.ui('ok'); if (r.ok) r.ok(); else r.step?.(1); }, () => { this.at = i; });
      if (r.level) {
        const n = r.level();
        for (let j = 0; j < 10; j++) {
          const bx = vx - 100 + j * 10;
          p.rect(bx, y + pad, 7, 7, j < n ? (on ? 0xb45f14 : AMBER) : on ? 0xcfc09a : 0x3a3654);
          app.hot(bx - 1, y0, 10, rh, () => { const d = j + 1 - n; for (let q = 0; q < Math.abs(d); q++) r.step?.(d > 0 ? 1 : -1); app.audio.ui('move'); }, () => { this.at = i; });
        }
        app.hot(vx - 118, y0, 17, rh, () => { for (let q = 0; q < 10; q++) r.step?.(-1); app.audio.ui('move'); }, () => { this.at = i; });
      } else if (r.value) {
        const v = r.value();
        if (r.step) {
          text(p, '>', vx, y + pad, ink, { align: 'r' }); text(p, v, vx - 40, y + pad, ink, { align: 'c' }); text(p, '<', vx - 80, y + pad, ink);
          app.hot(vx - 88, y0, 28, rh, () => { r.step?.(-1); app.audio.ui('move'); }, () => { this.at = i; });
        } else text(p, v, vx, y + pad, ink, { align: 'r' });
      }
      y += rh;
    });
  }
}

/** Break text into lines of at most n letters. */
export function wrap(s: string, n: number): string[] {
  const out: string[] = [];
  let l = '';
  for (const w of s.split(' ')) if (l && l.length + 1 + w.length > n) { out.push(l); l = w; } else l = l ? `${l} ${w}` : w;
  return l ? [...out, l] : out;
}
export function paragraph(p: Pix, s: string, x: number, y: number, n: number, c: Color = CREAM, lead = 11): number {
  for (const l of wrap(s, n)) { text(p, l, x, y, c); y += lead; }
  return y;
}
/** Nearest-pixel copy of part of a picture into a box: crisp at any whole reduction. */
export function picture(p: Pix, s: Pix, sx: number, sy: number, sw: number, sh: number, x: number, y: number, w: number, h: number): void {
  for (let j = 0; j < h; j++) {
    const ty = y + j, fy = Math.floor(sy + ((j + 0.5) * sh) / h);
    if (ty < 0 || ty >= p.h || fy < 0 || fy >= s.h) continue;
    for (let i = 0; i < w; i++) {
      const fx = Math.floor(sx + ((i + 0.5) * sw) / w), v = s.data[fy * s.w + fx];
      if (fx >= 0 && fx < s.w && x + i >= 0 && x + i < p.w && v >>> 24) p.data[ty * p.w + x + i] = v;
    }
  }
}
