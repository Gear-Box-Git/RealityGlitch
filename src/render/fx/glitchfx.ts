import type { Player, Solid } from '../../sim/types.ts';
import { WORLD_H, WORLD_W } from '../../sim/types.ts';
import type { World } from '../../sim/world.ts';
import { GLITCH, GLITCH_LIGHT } from '../palette.ts';
import type { Pix } from '../pix.ts';

/** What a telegraph may use. Everything here is outside the bubbles; they are drawn over it afterwards. */
export interface FxCtx {
  p: Pix; w: World; t: number;
  /** 0..1, eases in as the glitch lands. */
  k: number;
  /** Reduce flashing: move slowly, never blink. */
  calm: boolean;
  /** Draw player i again somewhere else, optionally as a magenta striped double. */
  figure(i: number, x: number, y: number, o?: { striped?: boolean; flip?: boolean }): void;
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
 * State that newer rules may put on the World. All optional: a telegraph whose state is missing draws
 * nothing, so render and rules can land in either order. Rename here when the rules settle.
 */
export interface LateState {
  /** Slope of the pull, -1..1, positive to the right. */
  tilt?: number;
  /** Vertical strips where time runs at `rate`. */
  timeBands?: { x: number; w: number; rate: number }[];
  /** Whose body each player drives, by player id. */
  bodyOf?: number[];
  /** Solids that are switched off, or about to be (`soon`), by id. */
  unloading?: { id: number; soon: boolean }[];
  /** Mirrored doubles. */
  copies?: { owner: number; x: number; y: number }[];
}
const late = (w: World) => w as World & LateState;

const live = (w: World): Player[] => w.players.filter((q) => q.dead <= 0);
const outside = (c: FxCtx, q: Player) => !c.w.inPin(q.x, q.y);
const tops = (w: World): Solid[] => w.solids.filter((s) => !s.gone && s.kind !== 'liquid');
const wrapTo = (v: number, n: number) => ((v % n) + n) % n;

/** Small arrowhead; dx,dy is one of the four directions. */
function chevron(p: Pix, x: number, y: number, dx: number, dy: number, s: number, c = GLITCH, a = 1): void {
  for (let i = 0; i < s; i++) for (const e of i ? [-1, 1] : [0]) p.rect(x - dx * i + (dy ? e * i : 0) - 1, y - dy * i + (dx ? e * i : 0) - 1, 2, 2, c, a);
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
  wrap: {
    over(c) {
      for (const side of [0, 1]) {
        const x = side ? WORLD_W - 1 : 1, off = wrapTo(c.t * 14, 14);
        for (let y = -14 + off; y < WORLD_H; y += 14) c.p.rect(side ? WORLD_W - 2 : 0, y, 2, 8, GLITCH);
        for (let i = 0; i < 6; i++) chevron(c.p, x + (side ? -1 : 1) * (6 - Math.floor(wrapTo(c.t * 1.5 + i * 0.3, 1) * 4)), 26 + i * 54, side ? 1 : -1, 0, 4, GLITCH_LIGHT);
      }
      // Half in, half out: the rest of the body shows at the far side.
      for (const q of live(c.w)) { const a = c.at(q.id), m = 24 * q.scale; if (a.x < m) c.figure(q.id, a.x + WORLD_W, a.y); else if (a.x > WORLD_W - m) c.figure(q.id, a.x - WORLD_W, a.y); }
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
  lowgrav: { under: (c) => drift(c, -1, 9, (x, y, i) => { const s = 2 + (i % 3), xx = x + Math.sin(c.t * 0.7 + i) * 6; c.p.ring(xx, y, s + 1, 1, GLITCH, 0.8 * c.k); c.p.rect(xx, y + s + 4, 1, 5 + s * 2, GLITCH, 0.35 * c.k); }) },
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
      const of = late(c.w).bodyOf; if (!of) return;
      of.forEach((to, from) => {
        const q = c.w.players[from], r = c.w.players[to]; if (!q || !r || q === r || q.dead > 0 || r.dead > 0) return;
        const a = c.at(from), b = c.at(to), n = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 14));
        for (let i = 0; i < n; i++) { const f = (i + wrapTo(c.t * 1.2, 1)) / n; c.p.rect(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f - Math.sin(f * Math.PI) * 16, 2, 2, i % 2 ? GLITCH : GLITCH_LIGHT); }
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
  lostsave: {
    over(c) {
      const s = c.w.save; if (c.w.inPin(s.x, s.y - 20)) return;
      const a = c.t * (c.calm ? 0.3 : 0.9);
      for (let i = 0; i < 12; i++) { const n = a + (i * Math.PI) / 6; c.p.rect(s.x + Math.cos(n) * 38 - 2, s.y - 22 + Math.sin(n) * 30 - 1, 4, 2, i % 2 ? GLITCH : GLITCH_LIGHT); }
      const y = s.y - 60 - (c.calm ? 0 : Math.round(Math.abs(Math.sin(c.t * 3)) * 4)); chevron(c.p, s.x, y + 6, 0, 1, 5, GLITCH_LIGHT); c.p.rect(s.x - 1, y - 4, 2, 9, GLITCH_LIGHT);
    },
  },
  timebands: {
    under(c) {
      for (const b of late(c.w).timeBands ?? []) {
        c.p.rect(b.x, 0, b.w, WORLD_H, b.rate < 1 ? 0x2a0e58 : 0xff6ad0, (b.rate < 1 ? 0.3 : 0.14) * c.k);
        for (const x of [b.x, b.x + b.w - 1]) for (let y = 0; y < WORLD_H; y += 8) c.p.rect(x, y, 1, 4, GLITCH);
        for (let i = 0; i < 5; i++) { const x = b.x + wrapTo(i * (b.w / 5) + c.t * 24 * b.rate, b.w); chevron(c.p, x, 30 + ((i * 71) % 250), 1, 0, 4, GLITCH, 0.6); if (b.rate > 1) chevron(c.p, x - 5, 30 + ((i * 71) % 250), 1, 0, 4, GLITCH, 0.6); }
      }
    },
  },
  rewind: {
    over(c) {
      const y = wrapTo(-c.t * (c.calm ? 20 : 70), WORLD_H + 40) - 20;
      for (let i = 0; i < 4; i++) c.p.rect(0, y + i * 5, WORLD_W, 1, GLITCH, 0.5 - i * 0.1);
      for (let i = 0; i < 2; i++) { chevron(c.p, 18 + i * 10, 30, -1, 0, 7, GLITCH_LIGHT); chevron(c.p, WORLD_W - 30 + i * 10, 30, -1, 0, 7, GLITCH_LIGHT); }
    },
  },
  unload: {
    over(c) {
      for (const u of late(c.w).unloading ?? []) {
        const s = c.w.solids.find((o) => o.id === u.id); if (!s) continue;
        const h = Math.max(6, Math.min(s.h, 14));
        // Going: a crawling dashed frame. Gone: only its corners stay, so the gap still reads.
        if (u.soon) { edge(c, s, 30, 6, 5, s.y - 1); edge(c, s, -30, 6, 5, s.y + h); } else for (const [x, d] of [[s.x, 1], [s.x + s.w - 1, -1]]) { c.p.rect(d > 0 ? x : x - 5, s.y, 6, 1, GLITCH); c.p.rect(x, s.y, 1, h, GLITCH); c.p.rect(d > 0 ? x : x - 5, s.y + h - 1, 6, 1, GLITCH); }
      }
    },
  },
  copy: { over(c) { for (const o of late(c.w).copies ?? []) if (!c.w.inPin(o.x, o.y)) c.figure(o.owner, o.x, o.y, { striped: true, flip: true }); } },
};
