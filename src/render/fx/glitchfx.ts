import type { Player, Solid } from '../../sim/types.ts';
import { WORLD_H, WORLD_W } from '../../sim/types.ts';
import type { World } from '../../sim/world.ts';
import { GLITCH, GLITCH_LIGHT, PLAYER } from '../palette.ts';
import type { Pix } from '../pix.ts';
import type { Ghost } from './echo.ts';

/** What a telegraph may use. Everything here is outside the bubbles; they are drawn over it afterwards. */
export interface FxCtx {
  p: Pix; w: World; t: number;
  /** 0..1, eases in as the glitch lands. */
  k: number;
  /** Reduce flashing: move slowly, never blink. */
  calm: boolean;
  /** Draw player i again somewhere else, optionally as a magenta ghost. */
  figure(i: number, x: number, y: number, o?: { ghost?: Ghost; flip?: boolean }): void;
  /** Where the renderer draws player i this frame. */
  at(i: number): { x: number; y: number };
}
export interface GlitchFx {
  /** After terrain, before props and figures; graded with the world. */
  under?(c: FxCtx): void;
  /** After figures and grading, so its magenta stays pure. */
  over?(c: FxCtx): void;
}

/**
 * State the rules branch keeps on the World, spelled as it is there. All optional, so a telegraph whose
 * state is absent draws nothing and the two can land in either order. Timers are Infinity while off.
 */
export interface LateState {
  tilt?: number; tiltFlipIn?: number;
  timeBands?: { x: number; w: number; rate: number }[];
  bodySwapIn?: number; bodySwapTo?: number[];
  rewindIn?: number; rewindTo?: ({ x: number; y: number } | null)[];
  saveHopIn?: number; saveNext?: { x: number; y: number } | null;
  magnetPole?: -1 | 0 | 1; magnetFlipIn?: number;
  doubles?: { owner: number; x: number; y: number; facing: 1 | -1; off: number }[];
  critters?: { kind: string; x: number; y: number; w: number; h: number; scale: number }[];
}
export const late = (w: World) => w as World & LateState;
/** Platform streaming: seconds until it goes, and until it is back. */
export const missing = (s: Solid): number => (s as Solid & { missing?: number }).missing ?? 0;
const missIn = (s: Solid): number => (s as Solid & { missIn?: number }).missIn ?? Infinity;

const live = (w: World): Player[] => w.players.filter((q) => q.dead <= 0);
const outside = (c: FxCtx, q: Player) => !c.w.inPin(q.x, q.y);
const tops = (w: World): Solid[] => w.solids.filter((s) => !s.gone && missing(s) <= 0 && s.kind !== 'liquid');
const wrapTo = (v: number, n: number) => ((v % n) + n) % n;

/** Small arrowhead; dx,dy is one of the four directions. */
function chevron(p: Pix, x: number, y: number, dx: number, dy: number, s: number, c = GLITCH, a = 1): void {
  for (let i = 0; i < s; i++) for (const e of i ? [-1, 1] : [0]) p.rect(x - dx * i + (dy ? e * i : 0) - 1, y - dy * i + (dx ? e * i : 0) - 1, 2, 2, c, a);
}
/** Four corners around a place, as if it were being cropped out: glitch outside, `c` inside. */
function frame(p: Pix, x: number, y: number, hw: number, hh: number, c: number): void {
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const [k, col] of [[0, GLITCH], [2, c]] as const) {
    const cx = Math.round(x) + sx * Math.round(hw - k), cy = Math.round(y) + sy * Math.round(hh - k), l = 9 - k;
    p.rect(sx < 0 ? cx : cx - l, cy, l, 2, col); p.rect(cx - (sx < 0 ? 0 : 2), sy < 0 ? cy : cy - l + 2, 2, l, col);
  }
}
/** Dashes that crawl along the walking edge of a solid. */
function edge(c: FxCtx, s: Solid, speed: number, len: number, gap: number, y = s.y): void {
  const n = len + gap, off = wrapTo(c.t * speed * (c.calm ? 0.4 : 1), n);
  for (let x = s.x - n + off; x < s.x + s.w; x += n) { const a = Math.max(s.x, x), b = Math.min(s.x + s.w, x + len); if (b > a) c.p.rect(a, y, b - a, 1, GLITCH, 0.9); }
}
/** Columns of small marks drifting up (dir -1) or down: the air itself moves. */
function drift(c: FxCtx, dir: number, speed: number, mark: (x: number, y: number, i: number) => void): void {
  for (let i = 0; i < 14; i++) mark(24 + i * 45.5 + ((i * 37) % 19), wrapTo(((i * 97) % WORLD_H) + dir * c.t * speed * (0.8 + (i % 3) * 0.2), WORLD_H + 20) - 10, i);
}
const badge = (c: FxCtx, q: Player): { x: number; y: number } => { const a = c.at(q.id), side = q.gdir * (q.h / 2 + 9); return { x: a.x, y: a.y + side }; };

export const GLITCH_FX: Record<string, GlitchFx> = {
  gravity: { under: (c) => drift(c, -1, 34, (x, y) => chevron(c.p, x, y, 0, -1, 4, GLITCH, 0.55 * c.k)) },
  swap: { under(c) { for (const s of c.w.solids) if (!s.gone && (s.mat === 'stone' || s.mat === 'water')) { edge(c, s, 14, 9, 13); edge(c, s, -9, 4, 21, s.y + 3); } } },
  edges: {
    over(c) {
      for (const side of [0, 1]) {
        const x = side ? WORLD_W - 1 : 1, off = wrapTo(c.t * 14, 14);
        for (let y = -14 + off; y < WORLD_H; y += 14) c.p.rect(side ? WORLD_W - 2 : 0, y, 2, 8, GLITCH);
        for (let i = 0; i < 6; i++) chevron(c.p, x + (side ? -1 : 1) * (6 - Math.floor(wrapTo(c.t * 1.5 + i * 0.3, 1) * 4)), 26 + i * 54, side ? 1 : -1, 0, 4, GLITCH_LIGHT);
      }
      // Half in, half out: the rest of the body shows at the far side.
      for (const q of live(c.w)) { const a = c.at(q.id), m = 24 * q.scale; if (!outside(c, q)) continue; else if (a.x < m) c.figure(q.id, a.x + WORLD_W, a.y); else if (a.x > WORLD_W - m) c.figure(q.id, a.x - WORLD_W, a.y); }
    },
  },
  mirror: {
    over(c) {
      for (const q of live(c.w)) if (outside(c, q)) {
        const b = badge(c, q), s = 6 + (c.calm ? 0 : Math.round(Math.sin(c.t * 5)));
        c.p.rect(b.x - s, b.y - 1, s * 2, 2, GLITCH); chevron(c.p, b.x - s, b.y, -1, 0, 4); chevron(c.p, b.x + s, b.y, 1, 0, 4);
      }
    },
  },
  ice: {
    under(c) {
      for (const s of tops(c.w)) {
        c.p.rect(s.x, s.y, s.w, 2, 0xe8f8ff, 0.7 * c.k); edge(c, s, 22, 5, 38);
        for (let i = 0; i * 46 < s.w; i++) { const x = s.x + 14 + i * 46, h = Math.min(s.h - 2, 7); if (h > 2) c.p.line(x, s.y + 2, x - h, s.y + 2 + h, 0xe8f8ff, 0.4 * c.k); }
      }
    },
    over(c) { for (const q of live(c.w)) if (q.grounded && Math.abs(q.vx) > 40 && outside(c, q)) { const a = c.at(q.id), y = a.y + (q.gdir * q.h) / 2 - 1, d = -Math.sign(q.vx), l = Math.abs(q.vx) * 0.14; for (const o of [4, -3]) c.p.rect(d > 0 ? a.x + o : a.x + o - l, y, l, 1, GLITCH_LIGHT); } },
  },
  bounce: {
    under(c) {
      for (const s of tops(c.w)) {
        edge(c, s, 0, 6, 6);
        const f = wrapTo(c.t * (c.calm ? 0.5 : 1.5), 1), y = s.y - 4 - Math.floor(f * 7);
        for (let i = 0; i < Math.max(1, Math.round(s.w / 60)); i++) chevron(c.p, s.x + (s.w * (i + 0.5)) / Math.max(1, Math.round(s.w / 60)), y, 0, -1, 4, GLITCH, (c.calm ? 0.6 : 1 - f * 0.7) * c.k);
      }
    },
  },
  leak: { under: (c) => drift(c, -1, 9, (x, y, i) => { const s = 2 + (i % 3), xx = x + Math.sin(c.t * 0.7 + i) * 6; c.p.ring(xx, y, s + 1, 1, GLITCH, 0.8 * c.k); c.p.rect(xx, y + s + 4, 1, 5 + s * 2, GLITCH, 0.35 * c.k); }) },
  tilt: {
    over(c) {
      const k = late(c.w).tilt; if (!k) return;
      // A plumb line in each upper corner, and arrows running downhill on the floors.
      for (const x of [40, WORLD_W - 40]) { c.p.line(x, 14, x + k * 14, 44, GLITCH_LIGHT); c.p.disc(x + k * 14, 46, 3, GLITCH); c.p.rect(x - 5, 12, 11, 2, GLITCH); }
      for (const s of tops(c.w)) for (let i = 0; i < s.w / 52; i++) { const x = s.x + wrapTo(i * 52 + c.t * k * 40, s.w); chevron(c.p, x, s.y + 1, Math.sign(k), 0, 3); }
    },
  },
  bodies: {
    over(c) {
      const { bodySwapTo: to = [], bodySwapIn: left = Infinity } = late(c.w), near = left < 1.5;
      to.forEach((id, from) => {
        const q = c.w.players[from], r = c.w.players[id]; if (!q || !r || q === r || q.dead > 0 || r.dead > 0) return;
        // A path in each rival's own colour to the place they will take, and a frame that closes on it.
        const a = c.at(from), b = c.at(id), n = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / (near ? 9 : 20)));
        for (let i = 0; i < n; i++) { const f = (i + wrapTo(c.t * (near && !c.calm ? 3 : 0.8), 1)) / n, s = near ? 3 : 2; c.p.rect(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f - Math.sin(f * Math.PI) * 18, s, s, i % 2 ? GLITCH : PLAYER[q.char]); }
        if (near) frame(c.p, b.x, b.y, 13 * r.scale + left * 8, 25 * r.scale + left * 8, PLAYER[q.char]);
      });
    },
  },
  awake: {
    over(c) {
      // Legs and wide eyes for every core that is not in someone's hands.
      for (const o of c.w.cores) {
        if (c.w.inPin(o.x, o.y)) continue;
        const run = Math.abs(o.vx) > 8 ? 1 : 0, s = Math.round(Math.sin(c.t * 18) * 2 * run), d = o.vx < 0 ? -1 : 1, x = Math.round(o.x), y = Math.round(o.y);
        c.p.rect(x - 3 + s, y + 5, 1, 5, GLITCH); c.p.rect(x + 2 - s, y + 5, 1, 5, GLITCH); c.p.rect(x - 3 + s + (d < 0 ? -1 : 0), y + 9, 2, 1, GLITCH); c.p.rect(x + 2 - s + (d < 0 ? -1 : 0), y + 9, 2, 1, GLITCH);
        c.p.rect(x - 3 + d, y - 2, 2, 3, 0x1a0a20); c.p.rect(x + 1 + d, y - 2, 2, 3, 0x1a0a20);
      }
    },
  },
  lost: {
    over(c) {
      const s = c.w.save, { saveNext: next, saveHopIn: left = Infinity } = late(c.w);
      if (!c.w.inPin(s.x, s.y - 20)) for (let i = 0; i < 12; i++) { const n = c.t * (c.calm ? 0.3 : 0.9) + (i * Math.PI) / 6; c.p.rect(s.x + Math.cos(n) * 38 - 2, s.y - 22 + Math.sin(n) * 30 - 1, 4, 2, i % 2 ? GLITCH : GLITCH_LIGHT); }
      if (!next) return;
      // Where it lands: an empty plinth that fills from the ground up.
      const f = Math.max(0, Math.min(1, 1 - left / 2)), x = next.x, y = next.y;
      for (let j = 0; j < 37 * f; j += 3) c.p.rect(x - 17 + j * 0.1, y - j - 2, 34 - j * 0.18, 2, GLITCH, 0.5);
      for (const [ax, ay, bx, by] of [[-17, 0, -13, -37], [18, 0, 15, -37], [-13, -37, 15, -37]]) c.p.line(x + ax, y + ay, x + bx, y + by, GLITCH_LIGHT);
      chevron(c.p, x, y - 44, 0, 1, 5, GLITCH_LIGHT);
    },
  },
  time: {
    under(c) {
      for (const b of late(c.w).timeBands ?? []) {
        if (b.rate === 1) continue;
        const slow = b.rate < 1, n = Math.max(1, Math.round(b.w / 40));
        c.p.rect(b.x, 0, b.w, WORLD_H, slow ? 0x2a0e58 : 0xff6ad0, (slow ? 0.3 : 0.12) * c.k);
        for (let y = 0; y < WORLD_H; y += 8) c.p.rect(b.x, y, 1, 4, GLITCH);
        for (let i = 0; i < n * 3; i++) {
          const x = b.x + wrapTo(i * 41 + c.t * 30 * b.rate * b.rate, b.w), y = 16 + ((i * 53) % 260);
          for (let k = 0; k < (slow ? 1 : 2); k++) if (x - k * 5 > b.x + 3) chevron(c.p, x - k * 5, y, 1, 0, slow ? 3 : 4, GLITCH, 0.6);
        }
      }
    },
  },
  rewind: {
    over(c) {
      const { rewindTo: to = [], rewindIn: left = Infinity } = late(c.w);
      for (let i = 0; i < 2; i++) { chevron(c.p, 18 + i * 10, 30, -1, 0, 7, GLITCH_LIGHT); chevron(c.p, WORLD_W - 30 + i * 10, 30, -1, 0, 7, GLITCH_LIGHT); }
      to.forEach((v, i) => {
        const q = c.w.players[i]; if (!v || !q || q.dead > 0 || !outside(c, q)) return;
        // The ghost you will snap back into, tied to you by a closing ring.
        c.figure(i, v.x, v.y, { ghost: 'hollow' });
        const a = c.at(i), n = Math.round(Math.hypot(a.x - v.x, a.y - v.y) / 12);
        for (let k = 1; k < n; k++) c.p.rect(v.x + ((a.x - v.x) * k) / n, v.y + ((a.y - v.y) * k) / n, 2, 2, GLITCH);
        c.p.ring(v.x, v.y, 26 + left * 12, 1, GLITCH_LIGHT);
      });
    },
  },
  missing: {
    over(c) {
      for (const s of c.w.solids) {
        const gone = missing(s), soon = missIn(s), h = Math.max(6, Math.min(s.h, 14));
        if (s.gone || (gone <= 0 && soon === Infinity) || c.w.inPin(s.x + s.w / 2, s.y)) continue;
        if (gone <= 0) {
          // Going: stripes eat it from both ends as the time runs out.
          const eat = Math.max(0, 1 - soon / 1.3) * s.w * 0.5;
          edge(c, s, 30, 6, 5, s.y - 1); edge(c, s, -30, 6, 5, s.y + h);
          for (let x = 0; x < eat; x += 5) { c.p.rect(s.x + x, s.y, 3, h, GLITCH); c.p.rect(s.x + s.w - x - 3, s.y, 3, h, GLITCH); }
        } else {
          // Gone: corners stay so the gap still reads, and grow inwards as it comes back.
          const l = 6 + Math.max(0, 1 - gone) * s.w * 0.5;
          for (const y of [s.y, s.y + h - 1]) { c.p.rect(s.x, y, l, 1, GLITCH); c.p.rect(s.x + s.w - l, y, l, 1, GLITCH); }
          c.p.rect(s.x, s.y, 1, h, GLITCH); c.p.rect(s.x + s.w - 1, s.y, 1, h, GLITCH);
        }
      }
    },
  },
  copy: { over(c) { for (const o of late(c.w).doubles ?? []) if (o.off <= 0 && !c.w.inPin(o.x, o.y) && c.w.players[o.owner]?.dead <= 0 && outside(c, c.w.players[o.owner])) c.figure(o.owner, o.x, o.y, { ghost: 'whole', flip: true }); } },
  magnet: {
    over(c) {
      const { magnetPole: pole = 0, magnetFlipIn: left = Infinity } = late(c.w); if (!pole) return;
      const on = live(c.w).filter((q) => outside(c, q));
      on.forEach((q, i) => {
        const a = c.at(q.id);
        // Rings close in while rivals attract and open out while they repel; they slow before the flip.
        const f = wrapTo(c.t * (c.calm ? 0.4 : left < 0.8 ? 0.4 : 1.2) * -pole, 1); c.p.ring(a.x, a.y, 24 + f * 14, 1, GLITCH, 0.8);
        for (const r of on.slice(i + 1)) {
          const b = c.at(r.id), dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); if (d > 190 || d < 40) continue;
          for (let k = 1; k < 8; k++) { const u = k / 8, bend = (k % 2 ? 3 : -3); c.p.rect(a.x + dx * u - (dy / d) * bend, a.y + dy * u + (dx / d) * bend, 3, 2, pole > 0 ? GLITCH : GLITCH_LIGHT); }
        }
      });
    },
  },
  // A small core over anyone who can lose one by touch.
  tag: { over(c) { for (const q of live(c.w)) if (q.carrying && outside(c, q)) { const a = c.at(q.id), r = 22 * q.scale + (c.calm ? 0 : Math.round(Math.sin(c.t * 6) * 2)); for (let i = 0; i < 8; i++) { const n = c.t + (i * Math.PI) / 4; c.p.rect(a.x + Math.cos(n) * r - 1, a.y + Math.sin(n) * r * 1.2 - 1, 3, 3, i % 2 ? GLITCH : GLITCH_LIGHT); } } } },
  // A spring on every head.
  stomp: { over(c) { for (const q of live(c.w)) if (outside(c, q)) { const a = c.at(q.id), y = a.y - (q.gdir * q.h) / 2; for (let i = 0; i < 3; i++) c.p.rect(a.x - 8 + (i % 2) * 2, y - q.gdir * (i * 2 + 1), 15, 1, i % 2 ? GLITCH_LIGHT : GLITCH); } } },
  // Cracks under the ground's edge, and a warning line under anyone who is about to land.
  impact: {
    under(c) { for (const s of tops(c.w)) for (let i = 0; i < s.w / 40; i++) { const x = s.x + 12 + i * 40, h = Math.min(6, s.h - 2); if (x + 6 > s.x + s.w) break; c.p.line(x, s.y, x + 3, s.y + h / 2, GLITCH); c.p.line(x + 3, s.y + h / 2, x, s.y + h, GLITCH); } },
    over(c) { for (const q of live(c.w)) if (!q.grounded && q.vy * q.gdir > 160 && outside(c, q)) { const a = c.at(q.id), y = a.y + q.gdir * (q.h / 2 + 5); chevron(c.p, a.x, y + q.gdir * 4, 0, q.gdir, 5, GLITCH_LIGHT); } },
  },
};
