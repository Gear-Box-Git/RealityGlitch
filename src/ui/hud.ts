import { CHARS } from '../sim/chars.ts';
import { glitchById, type GlitchDef } from '../sim/glitches.ts';
import { WORLD_H, WORLD_W, type Player, type SimEvent } from '../sim/types.ts';
import type { World } from '../sim/world.ts';
import { CREAM, GLITCH, GLITCH_LIGHT, INK, PLAYER, TEXT_DIM } from '../render/palette.ts';
import { text, textWidth } from '../render/font.ts';
import { mix, type Pix } from '../render/pix.ts';
import { AMBER, BAR, H, W } from './widgets.ts';

export const clock = (s: number) => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;
/** Pips shown before the number has to speak for itself. */
export const MAX_PIPS = 10;
const PIN_WAIT = 25, SEAT_W = 70, LANDED = 1.6;

export interface Caption { text: string; kind: 'place' | 'pin' | 'glitch'; }
/** What the lower bar says: the headline that sits in the bar, then glitches to stack above it, newest first. */
export function captions(w: World): Caption[] {
  const g: Caption[] = w.active.map((a) => ({ text: a.def.caption, kind: 'glitch' as const })).reverse();
  if (w.crashed) return [{ text: `REALITY FAILING ${clock(w.left)}`, kind: 'glitch' }, ...g];
  if (w.pins.length) return [{ text: 'PIN HOLDING', kind: 'pin' }, ...g];
  return g.length ? g : [{ text: w.level.caption, kind: 'place' }];
}

export interface View { x: number; y: number; w: number; h: number; }
/** World position to HUD pixels, through the camera. */
export const toHud = (v: View, x: number, y: number): [number, number] =>
  [((x - v.x) / v.w) * W, (H - (W * WORLD_H) / WORLD_W) / 2 + ((y - v.y) / v.h) * ((W * WORLD_H) / WORLD_W)];

const crown = (p: Pix, x: number, y: number) => {
  p.rect(x, y + 4, 9, 2, 0xffd76a); for (const i of [0, 4, 8]) p.rect(x + i, y, 1, 4, 0xffd76a);
  p.rect(x + 1, y + 2, 1, 2, 0xffd76a); p.rect(x + 3, y + 2, 3, 2, 0xffd76a); p.rect(x + 7, y + 2, 1, 2, 0xffd76a);
};
/** Map-pin icon, filled from the bottom as it recharges. */
export function pinIcon(p: Pix, x: number, y: number, c: number, full: number): void {
  const rows = [[1, 5], [0, 7], [0, 7], [0, 7], [1, 5], [2, 3], [3, 1], [3, 1], [3, 1]], cut = Math.round(rows.length * (1 - full));
  rows.forEach(([o, n], j) => p.rect(x + o, y + j, n, 1, j < cut ? 0x34343e : full >= 1 ? c : mix(c, 0x000000, 0.45)));
  p.rect(x + 2, y + 1, 3, 2, INK);
  if (full >= 1) p.rect(x + 1, y + 1, 1, 2, CREAM);
}

/** Everything drawn over the stage during a match. */
export class Hud {
  private landed: { def: GlitchDef; t: number } | null = null;
  private failing = 0;
  /** Where the banner is, and where it is sliding to; null while there is none. */
  private spot: { y: number; to: number } | null = null;
  /** `tags` are the labels shown over players' heads: P1, P2, BOT. */
  constructor(readonly tags: string[]) {}
  update(events: SimEvent[], dt: number): void {
    for (const e of events) {
      if (e.type === 'glitch') this.landed = { def: glitchById(e.id), t: LANDED };
      if (e.type === 'crash') this.failing = 3.5;
    }
    if (this.landed && (this.landed.t -= dt) <= 0) this.landed = null;
    this.failing = Math.max(0, this.failing - dt);
  }

  /** `live` is false under a menu, which has its own use for the middle of the screen. */
  draw(p: Pix, w: World, view: View, live = true): void {
    this.names(p, w, view);
    p.rect(0, 0, W, BAR, INK); p.rect(0, H - BAR, W, BAR, INK);
    const lead = w.leader();
    w.players.forEach((q, i) => this.seat(p, q, 8 + i * SEAT_W, q === lead));
    this.caption(p, w);
    if (!live) return;
    this.clock(p, w);
    if (w.over) { this.big(p, 'TIME!', 6, CREAM); return; }
    if (w.countdown > 0) {
      this.big(p, String(Math.ceil(w.countdown)), 8, CREAM);
      const goal = 'TAKE GLOWING CORES TO THE SAVE POINT', gw = textWidth(goal) + 16;
      p.rect((W - gw) / 2, 26, gw, 15, INK); text(p, goal, W / 2, 30, CREAM, { align: 'c' });
    }
    else if (w.time < 0.8) this.big(p, 'GO!', 6, CREAM);
    this.banner(p, w, view);
  }

  private seat(p: Pix, q: Player, x: number, leads: boolean): void {
    const y = H - BAR, c = PLAYER[q.char];
    pinIcon(p, x, y + 4, c, q.pinCd > 0 ? Math.max(0, 1 - q.pinCd / PIN_WAIT) : 1);
    const n = String(q.banked);
    text(p, n, x + 11, y + 5, q.bankT > 0 ? CREAM : c);
    const px = x + 11 + textWidth(n) + 4, shown = Math.min(MAX_PIPS, q.banked), two = q.banked > 5;
    for (let i = 0; i < shown; i++) p.rect(px + (i % 5) * 5, y + (two ? 4 : 6) + Math.floor(i / 5) * 5, 4, 4, c);
    if (leads) crown(p, px + Math.min(5, shown) * 5 + 2, y + 5);
  }

  private caption(p: Pix, w: World): void {
    const [head, ...rest] = captions(w), right = W - 8, y = H - BAR;
    text(p, head.text, right, y + 5, head.kind === 'glitch' ? GLITCH_LIGHT : head.kind === 'pin' ? CREAM : TEXT_DIM, { align: 'r' });
    // Older glitches climb out of the bar on black tabs, two to a row when they fit.
    let row = y, x = right;
    for (const c of rest) {
      const cw = textWidth(c.text);
      if (row === y || x - cw < right - 210) { row -= 11; x = right; p.rect(W - 8 - cw - 8, row, cw + 16, 11, INK); } else p.rect(x - cw - 8, row, cw + 22, 11, INK);
      text(p, c.text, x, row + 3, GLITCH_LIGHT, { align: 'r' });
      x -= cw + 14;
    }
  }

  private clock(p: Pix, w: World): void {
    const last = w.left <= 10 && !w.over, s = clock(w.left), cw = textWidth(s, 2) + 16;
    p.rect(W / 2 - cw / 2, 0, cw, 20, INK);
    text(p, s, W / 2, 3, w.left <= 30 ? AMBER : CREAM, { align: 'c', scale: 2 });
    if (last) this.big(p, String(Math.ceil(w.left)), 5, CREAM, 34);
  }

  private big(p: Pix, s: string, k: number, c: number, y = 100 - k * 3): void { text(p, s, W / 2, y, c, { align: 'c', scale: k, shadow: 0x0c0a14 }); }

  /** The warning, its 3-2-1 and what to do about it; then the same words once it lands. */
  private banner(p: Pix, w: World, v: View): void {
    const warn = w.warning && w.warnT > 0 ? w.warning : null, def = warn ?? this.landed?.def;
    let title: string, hint: string;
    if (def) { title = def.caption; hint = def.hint; }
    else if (this.failing > 0) { title = 'REALITY FAILING'; hint = 'THE GROUND IS BREAKING UP'; }
    else { this.spot = null; return; }
    const k = textWidth(title, 2) > 330 ? 1 : 2;
    const tw = Math.max(textWidth(title, k), textWidth(hint)), bw = tw + 24 + (warn ? 30 : 0), x = Math.round((W - bw) / 2);
    // It never sits on a rival: the first clear height wins, and it only moves when someone arrives behind it.
    const inWay = (y: number) => w.players.filter((q) => {
      if (q.dead > 0) return false;
      const [hx, hy] = toHud(v, q.x, q.y), hw = ((q.w / 2 + 6) * W) / v.w, hh = ((q.h / 2 + 8) * W) / v.w;
      return hx + hw > x && hx - hw < x + bw && hy + hh > y && hy - hh < y + 34;
    }).length;
    // The final count owns the top of the screen.
    const spots = [26, 74, 112, 150].filter((y) => y > 70 || w.left > 10);
    if (!this.spot || !spots.includes(this.spot.to) || inWay(this.spot.to)) {
      const to = spots.reduce((a, b) => (inWay(b) < inWay(a) ? b : a));
      if (this.spot) this.spot.to = to; else this.spot = { y: to, to };
    }
    this.spot.y += (this.spot.to - this.spot.y) * 0.3;
    const y = Math.round(this.spot.y);
    p.rect(x, y, bw, 34, INK); p.rect(x, y, 3, 34, GLITCH);
    const tx = x + 14;
    text(p, title, tx, y + (k === 2 ? 5 : 8), GLITCH_LIGHT, { scale: k });
    text(p, hint, tx, y + 23, CREAM);
    if (warn) { p.rect(x + bw - 30, y, 30, 34, GLITCH); text(p, String(Math.max(1, Math.ceil(w.warnT))), x + bw - 15, y + 7, INK, { align: 'c', scale: 3 }); }
  }

  /** Who is who, for the first moments. */
  private names(p: Pix, w: World, v: View): void {
    if (w.time > 2.5 || w.over) return;
    const used: [number, number, number][] = [];
    for (const q of [...w.players].sort((a, b) => a.x - b.x)) {
      if (q.dead > 0) continue;
      const s = `${this.tags[q.id]} ${CHARS[q.char].name}`, tw = textWidth(s) + 8;
      let [x, y] = toHud(v, q.x, q.y - q.gdir * (q.h / 2));
      x = Math.round(Math.max(tw / 2 + 2, Math.min(W - tw / 2 - 2, x))); y = Math.round(y) - 32;
      while (used.some(([ux, uy, uw]) => Math.abs(ux - x) < (uw + tw) / 2 + 2 && Math.abs(uy - y) < 13)) y -= 13;
      used.push([x, y, tw]);
      p.rect(x - tw / 2, y, tw, 11, INK); p.poly([[x - 4, y + 11], [x + 4, y + 11], [x, y + 15]], INK);
      text(p, s, x, y + 2, PLAYER[q.char], { align: 'c' });
    }
  }
}
