import { WORLD_H, WORLD_W, type Body, type Player, type Solid } from '../sim/types.ts';
import { blocksFor } from '../sim/physics.ts';
import type { World } from '../sim/world.ts';
import { fly, rise, type Aim, type Flight, type Kit, type Leap, type Rect } from './arc.ts';

/** A thing you can stand on: a stretch of x (for the body's centre) at one height, in body space. */
export interface Ledge {
  i: number;
  /** Id of what holds it up, stable while the object lives: solid or crate id, -2 echo, 0 the top bar. */
  id: number;
  x0: number; x1: number; y: number;
  oneway: boolean; swim: boolean;
  /** Is each end a drop (not a wall)? */
  open0: boolean; open1: boolean;
  ref: { x: number; y: number } | null; rx: number; ry: number;
  out: Edge[];
  /** Falling away right now. */
  sinking: boolean;
}
export interface Edge {
  i: number;
  a: Ledge; b: Ledge; how: Leap;
  /** Take off anywhere in here. */
  l0: number; l1: number;
  /** Come down here; NaN means straight above or below the take-off. */
  land: number;
  hold: number | null;
  /** Needs a running start in this direction. */
  run: -1 | 0 | 1;
  t: number;
  key: string;
}
interface Piece extends Rect { id: number; ref: { x: number; y: number } | null; rx: number; ry: number; kind: string | null; solid: Solid | null; }

/** How far a ledge has drifted since the graph was built (islands bob, crates slide). */
export const offX = (l: Ledge) => (l.ref ? l.ref.x - l.rx : 0);
export const offY = (l: Ledge, k: Kit) => (l.ref ? (l.ref.y - l.ry) * k.gdir : 0);

const EXTRA: Record<Leap, number> = { jump: 0.05, fall: 0.03, drop: 0.12, double: 0.15, wall: 0.35, float: 0.1, flip: 0.5, dash: 0.45, blink: 0.6, wrap: 0.1 };

/** Ground that shows it is about to go: cracking, dropping, or flickering out. Reads the same tells the renderer draws. */
export function doomedSolid(s: Solid): boolean {
  const tell = s as Solid & { missIn?: number; missing?: number };
  return s.fallIn < 1.3 || (tell.missIn ?? Infinity) < 1.1 || (tell.missing ?? 0) > 0;
}

export class Nav {
  ledges: Ledge[] = [];
  edges: Edge[] = [];
  pieces: Piece[] = [];
  private pins = 0;
  private echoes = 0;
  private tag = '';

  constructor(readonly kit: Kit) {}

  /** Cheap test of whether the world still matches what the graph was built from. */
  stale(w: World, kit: Kit): boolean {
    if (kit !== this.kit || w.pins.length !== this.pins || this.tag !== glitchTag(w)) return true;
    for (const p of this.pieces) {
      if (p.ref && (Math.abs(p.ref.x - p.rx) > 7 || Math.abs(p.ref.y - p.ry) > 7)) return true;
    }
    if (w.echoes.length !== this.echoes && w.tick - this.born > 45) return true;
    return census(w) !== this.live;
  }
  private live = 0;
  private born = 0;

  static build(w: World, kit: Kit, me: Player): Nav {
    const n = new Nav(kit);
    n.born = w.tick;
    n.pins = w.pins.length; n.echoes = w.echoes.length; n.tag = glitchTag(w);
    n.live = census(w);
    n.gather(w, me);
    n.findLedges();
    return n;
  }
  /** Leaps are worked out a few ledges at a time so that no frame pays for a whole map. True when complete. */
  grow(ledges: number): boolean {
    while (ledges-- > 0 && this.grown < this.ledges.length) this.link(this.ledges[this.grown++]);
    return this.grown >= this.ledges.length;
  }
  private grown = 0;
  age(w: World): number { return w.tick - this.born; }

  private gather(w: World, me: Player): void {
    const k = this.kit;
    const add = (x: number, y: number, bw: number, bh: number, oneway: boolean, liquid: boolean, id: number, ref: Piece['ref'], solid: Solid | null) => {
      const y0 = k.gdir > 0 ? y : -(y + bh);
      this.pieces.push({ x0: x, x1: x + bw, y0, y1: y0 + bh, oneway, liquid, id, ref, rx: ref ? ref.x : 0, ry: ref ? ref.y : 0, kind: null, solid });
    };
    const probe = { ...me } as Body;
    const scan = (x: number, y: number, lo: number, hi: number) => {
      probe.x = x; probe.y = y;
      for (const b of blocksFor(w, probe)) {
        const x0 = Math.max(lo, b.x), x1 = Math.min(hi, b.x + b.w);
        if (x1 - x0 < 6) continue;
        if (b.id === -2) { if (this.pieces.filter((q) => q.id === -2).length < 6) add(x0, b.y, x1 - x0, b.h, true, false, -2, null, null); continue; }
        const s = w.solids.find((q) => q.id === b.id), c = s ? null : w.crates.find((q) => q.id === b.id);
        if (c && (!c.grounded || Math.abs(c.vx) > 12)) continue;
        // An island on its way down is only a floor for whoever is on it.
        if (s && s.vy > 14 && doomedSolid(s) && me.groundId !== s.id) continue;
        add(x0, b.y, x1 - x0, b.h, b.oneway, false, b.id, s ?? c ?? null, s ?? null);
      }
      if (k.gdir > 0) for (const s of w.solids) {
        if (w.kindFor(s, x, y) !== 'liquid' || doomedSolid(s)) continue;
        const x0 = Math.max(lo, s.x), x1 = Math.min(hi, s.x + s.w);
        if (x1 - x0 > 10) add(x0, s.y, x1 - x0, s.h, false, true, s.id, s, s);
      }
    };
    // Inside a Pin the rules differ, so the ground there is looked at separately.
    const cuts = w.pins.filter((p) => p.t > 0.6).map((p) => ({ x: p.x, y: p.y, r: 60 })).sort((a, b) => a.x - b.x);
    let from = -WORLD_W;
    for (const c of cuts) {
      if (c.x - c.r > from) scan(-999, -999, from, c.x - c.r);
      scan(c.x, c.y, Math.max(from, c.x - c.r), c.x + c.r);
      from = Math.max(from, c.x + c.r);
    }
    scan(-999, -999, from, WORLD_W * 2);
    if (k.gdir < 0) this.pieces.push({ x0: -50, x1: WORLD_W + 50, y0: 0, y1: 60, oneway: false, liquid: false, id: 0, ref: null, rx: 0, ry: 0, kind: null, solid: null });
  }

  private findLedges(): void {
    const k = this.kit, hw = k.w / 2;
    const tops = this.pieces.map((p) => ({ ...p })).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
    // Join neighbours that a stride crosses without noticing.
    for (let i = 0; i < tops.length; i++) for (let j = 0; j < tops.length; j++) {
      const a = tops[i], b = tops[j];
      if (i === j || a.liquid !== b.liquid || a.oneway !== b.oneway || a.id === -2 || b.id === -2) continue;
      if (Math.abs(a.y0 - b.y0) <= 3 && b.x0 >= a.x0 && b.x0 - a.x1 < Math.min(8, k.w * 0.6) && b.x1 > a.x1) {
        a.x1 = b.x1; tops.splice(j, 1); j = -1; if (i >= tops.length) break;
      }
    }
    for (const p of tops) {
      if (k.gdir > 0 ? p.y0 < k.h - 2 || p.y0 > WORLD_H + 2 : -p.y0 > WORLD_H - 14) continue;
      const swim = p.liquid && k.char !== 'zip';
      let parts: { a: number; b: number; o0: boolean; o1: boolean }[] = [{ a: p.x0 + 1, b: p.x1 - 1, o0: true, o1: true }];
      const clip = (lo: number, hi: number) => {
        parts = parts.flatMap((q) => {
          if (hi <= q.a || lo >= q.b) return [q];
          const r = [];
          if (lo > q.a + 3) r.push({ ...q, b: lo, o1: false });
          if (hi < q.b - 3) r.push({ ...q, a: hi, o0: false });
          return r;
        });
      };
      clip(-9999, hw); clip(WORLD_W - hw, 9999);
      for (const q of this.pieces) {
        if (q.oneway || q.liquid || q.y1 <= p.y0 - k.h + 1 || q.y0 >= p.y0 - 5.5) continue;
        const small = q.x1 - q.x0 < 40 && q.solid === null;
        if (!small) clip(q.x0 - hw, q.x1 + hw);
      }
      for (const q of parts) {
        if (q.b - q.a < 3) continue;
        this.ledges.push({
          i: this.ledges.length, id: p.id, x0: q.a, x1: q.b, y: p.y0, oneway: p.oneway, swim, open0: q.o0, open1: q.o1,
          ref: p.ref, rx: p.rx, ry: p.ry, out: [], sinking: !!p.solid && doomedSolid(p.solid),
        });
      }
    }
  }

  private link(a: Ledge): void {
    const k = this.kit, v = a.id === 0 ? k.jumpTop : k.jump, up1 = rise(k, v);
    const extra = k.char === 'zip' ? up1 * 0.81 + 88 : k.char === 'vex' ? 260 : k.char === 'null' ? 84 : 0;
    const slack = k.char === 'null' ? 230 : k.char === 'zip' ? 220 : k.char === 'vex' ? 130 : 0;
    for (const b of this.ledges) {
      if (a === b || b.sinking) continue;
      const dy = a.y - b.y;
      if (dy > up1 + extra) continue;
      const gap = Math.max(0, b.x0 - a.x1, a.x0 - b.x1);
      const T = v / k.g + Math.sqrt((2 * Math.max(0, up1 - dy)) / k.g);
      if (gap <= k.run * T + 14 + slack) this.join(a, b, dy, gap, up1);
    }
    if (k.wrap) for (const side of [-1, 1] as const) {
      if (side < 0 ? a.x0 > k.w : a.x1 < WORLD_W - k.w) continue;
      // Out of one side and in at the other, onto whatever is there at this height or below.
      const x = side < 0 ? WORLD_W - k.w / 2 : k.w / 2, b = this.under(x, a.y - 3);
      if (!b || b === a && a.x1 - a.x0 < 300) continue;
      const e: Edge = { i: this.edges.length, a, b, how: 'wrap', l0: (side < 0 ? a.x0 : a.x1) - 2, l1: (side < 0 ? a.x0 : a.x1) + 2, land: x, hold: null, run: side, t: 0.15 + Math.sqrt((2 * Math.max(0, b.y - a.y)) / k.g), key: `${a.id}>${b.id}wrap` };
      this.edges.push(e); a.out.push(e);
    }
  }

  private near(a: Ledge, b: Ledge): Rect[] {
    const k = this.kit, x0 = Math.min(Math.max(a.x0, b.x0 - 90), b.x0) - 60, x1 = Math.max(Math.min(a.x1, b.x1 + 90), b.x1) + 60;
    const top = Math.min(a.y, b.y) - 130 - k.h, bot = Math.max(a.y, b.y) + 12;
    return this.pieces.filter((p) => p.x1 > x0 && p.x0 < x1 && p.y1 > top && p.y0 < bot);
  }

  private join(a: Ledge, b: Ledge, dy: number, gap: number, up1: number): void {
    const k = this.kit, hw = k.w / 2, rects = this.near(a, b);
    const m = Math.min(7, (b.x1 - b.x0) / 2);
    const inB = (x: number) => Math.max(b.x0 + m, Math.min(b.x1 - m, x));
    const inA = (x: number) => Math.max(a.x0 + 1, Math.min(a.x1 - 1, x));
    const aim: Aim = { x: 0, y: b.y, hold: null };
    // Kicking off a wall needs a wall near where the climb goes.
    const wx0 = Math.min(a.x1, b.x0) - 30, wx1 = Math.max(a.x0, b.x1) + 30;
    const walls = k.char === 'vex' && (wx0 < 20 || wx1 > WORLD_W - 20 || rects.some((r) => !r.oneway && !r.liquid && r.y1 - r.y0 > 24 && r.y0 < a.y - 20));
    const f = {} as Flight;
    const test = (how: Leap, x: number, vx: number, tx: number, hold: number | null): number => {
      f.x = x; f.y = a.y; f.vx = vx; f.vy = how === 'fall' || how === 'drop' ? 0 : a.id === 0 ? -k.jumpTop : -k.jump;
      f.wall = 0; f.airJumps = k.char === 'zip' ? 1 : 0; f.ready = true; f.float = 1.4; f.dash = 0; f.dx = 0; f.dy = 0;
      aim.x = tx; aim.hold = hold;
      return fly(k, rects, f, how, aim, b.x0, b.x1);
    };
    const push = (how: Leap, l0: number, l1: number, land: number, hold: number | null, run: -1 | 0 | 1, t: number) => {
      const e: Edge = { i: this.edges.length, a, b, how, l0, l1, land, hold, run, t: t + EXTRA[how] + (a.swim ? 0.7 : 0), key: `${a.id}>${b.id}${how}` };
      this.edges.push(e); a.out.push(e);
    };
    const span = (how: Leap): boolean => {
      const o0 = Math.max(a.x0, b.x0) + 2, o1 = Math.min(a.x1, b.x1) - 2;
      if (o1 < o0) return false;
      const n = o1 - o0 < 30 ? 2 : o1 - o0 < 120 ? 4 : 6;
      let best0 = 0, best1 = -1, s0 = -1, s1 = -1, tt = 0, any = false;
      for (let i = 0; i <= n; i++) {
        const x = o0 + ((o1 - o0) * i) / n;
        const t = i <= n ? test(how, x, 0, x, null) : -1;
        if (t > 0) { tt = t; any = true; if (s0 < 0) s0 = x; s1 = x; if (s1 - s0 >= best1 - best0) { best0 = s0; best1 = s1; } } else s0 = -1;
      }
      if (!any) return false;
      if (best1 - best0 < 6) push(how, best0 - 2, best0 + 2, best0, null, 0, tt);
      else push(how, best0, best1, NaN, null, 0, tt);
      return true;
    };
    let falls = false;
    if (dy < -3 && !a.swim) {
      if (a.oneway) falls = span('drop');
      for (const side of [-1, 1] as const) {
        if (side < 0 ? !a.open0 : !a.open1) continue;
        const e = side < 0 ? a.x0 : a.x1, x = e + side * (hw + 1);
        for (const reach of [8, 50, 100]) {
          const tx = inB(x + side * reach);
          if (Math.abs(tx - x) > reach + 60) continue;
          const t = test('fall', x, side * k.run * 0.8, tx, null);
          if (t > 0) { push('fall', e - 2, e + 2, tx, null, side, t); falls = true; break; }
        }
      }
    }
    if (dy < -30 && falls && gap === 0) return;
    const modes: Leap[] = k.char === 'zip' ? ['jump', 'double', 'flip'] : k.char === 'vex' ? (walls ? ['jump', 'wall', 'dash'] : ['jump', 'dash']) : k.char === 'null' ? ['jump', 'float', 'blink'] : ['jump'];
    // Up through a one-way platform, from anywhere underneath.
    if (b.oneway && dy > 3 && gap === 0) for (const how of modes) {
      if (how === 'float' || (how === 'jump' && dy > up1 - 2)) continue;
      if (span(how)) return;
    }
    const near0 = b.x0 - (b.oneway ? 0 : hw + 2), near1 = b.x1 + (b.oneway ? 0 : hw + 2);
    for (const how of modes) {
      if (how === 'jump' && dy > up1 - 1) continue;
      if (how === 'float' && dy > up1 - 1) continue;
      let ok = false;
      for (const side of [-1, 1] as const) {
        const edge = side < 0 ? near0 : near1;
        if (side < 0 ? a.x0 > edge + 2 : a.x1 < edge - 2) continue;
        // A wall climb has to lean on the wall; anything else keeps just clear of it.
        const l = inA(edge), hold = !b.oneway && dy > 3 ? edge - side * (how === 'wall' ? 8 : 0) : null;
        // Little hop first, then a leap with a run at it.
        const far = Math.abs(l - (side < 0 ? b.x0 : b.x1));
        for (const run of far > 20 ? [0, 1] : [0]) {
          const dir = -side as -1 | 1;
          if (run && (a.swim || a.x1 - a.x0 < 34)) continue;
          const tx = inB((side < 0 ? b.x0 : b.x1) + dir * 12);
          // A running jump leaves from the very lip; the last stretch only when nothing safer will do.
          for (const lip of run && (dir > 0 ? a.open1 && l > a.x1 - 3 : a.open0 && l < a.x0 + 3) ? [0, hw * 0.8] : [0]) {
            const at = l + dir * lip, t = test(how, at, run ? dir * k.run * 0.9 : 0, tx, hold);
            if (t > 0) { push(how, at - 3, at + 3, tx, hold, run ? dir : 0, t + lip * 0.02); ok = true; break; }
          }
          if (ok) break;
        }
      }
      if (ok) return;
    }
  }

  /** The ledge under these feet (body space), if they are on one. */
  at(x: number, y: number, groundId = -9, tol = 4): Ledge | null {
    const hw = this.kit.w / 2;
    let best: Ledge | null = null, bd = 1e9;
    for (const l of this.ledges) {
      const ox = offX(l), dy = Math.abs(l.y + offY(l, this.kit) - y);
      if (dy > tol || x < l.x0 + ox - hw - 2 || x > l.x1 + ox + hw + 2) continue;
      const d = dy + (l.id === groundId ? 0 : 5) + Math.max(0, l.x0 + ox - x, x - l.x1 - ox);
      if (d < bd) { bd = d; best = l; }
    }
    return best;
  }
  /** First ledge below a point. */
  under(x: number, y: number): Ledge | null {
    let best: Ledge | null = null;
    for (const l of this.ledges) {
      if (x < l.x0 + offX(l) - 6 || x > l.x1 + offX(l) + 6 || l.y < y - 5) continue;
      if (!best || l.y < best.y) best = l;
    }
    return best;
  }
}

/** Changes when a solid comes, goes or starts to give way. */
const census = (w: World) => { let n = 0; for (const s of w.solids) if (!s.gone) n += doomedSolid(s) ? 101 : 1; return n; };
const glitchTag = (w: World) => { let s = ''; for (const a of w.active) s += a.def.id; return s; };

/** Somewhere to be: a place on a ledge, how long it takes from there, and what to do once there. */
export interface Spot { l: Ledge; x: number; extra: number; do: 'stand' | 'hop' | 'drop'; }
export interface Start { l: Ledge; x: number; t: number; how: Leap | null; aim: number; }

/** Travel times from where the bot is to everywhere (one Dijkstra pass over the edges). */
export class Trip {
  cost: Float64Array;
  landX: Float64Array;
  private from: Int32Array;
  private src: Int32Array;
  constructor(readonly nav: Nav, readonly starts: Start[], fear: (e: Edge) => number) {
    const E = nav.edges, n = E.length, run = nav.kit.run;
    this.cost = new Float64Array(n).fill(Infinity);
    this.landX = new Float64Array(n);
    this.from = new Int32Array(n).fill(-1);
    this.src = new Int32Array(n).fill(-1);
    const done = new Uint8Array(n);
    const relax = (l: Ledge, x: number, t: number, parent: number, src: number) => {
      const v = l.swim ? run * 0.45 : run;
      for (const e of l.out) {
        if (done[e.i]) continue;
        const go = x < e.l0 ? e.l0 : x > e.l1 ? e.l1 : x;
        let c = t + Math.abs(go - x) / v + e.t + fear(e);
        if (e.run && Math.abs(go - x) < 26) c += 0.3;
        if (c < this.cost[e.i]) { this.cost[e.i] = c; this.landX[e.i] = Number.isNaN(e.land) ? go : e.land; this.from[e.i] = parent; this.src[e.i] = src; }
      }
    };
    starts.forEach((s, i) => relax(s.l, s.x, s.t, -1, i));
    for (;;) {
      let b = -1, bc = Infinity;
      for (let i = 0; i < n; i++) if (!done[i] && this.cost[i] < bc) { bc = this.cost[i]; b = i; }
      if (b < 0) break;
      done[b] = 1;
      relax(E[b].b, this.landX[b], bc, b, this.src[b]);
    }
  }
  /** Seconds to a spot, or Infinity. */
  time(s: Spot): number { return this.best(s).t; }
  private best(s: Spot): { t: number; e: number; src: number } {
    const v = this.nav.kit.run * (s.l.swim ? 0.45 : 1);
    let t = Infinity, e = -1, src = -1;
    this.starts.forEach((q, i) => { if (q.l === s.l) { const c = q.t + Math.abs(q.x - s.x) / v; if (c < t) { t = c; e = -1; src = i; } } });
    for (const g of this.nav.edges) {
      if (g.b !== s.l) continue;
      const c = this.cost[g.i] + Math.abs(this.landX[g.i] - s.x) / v;
      if (c < t) { t = c; e = g.i; src = this.src[g.i]; }
    }
    return { t: t + s.extra, e, src };
  }
  route(s: Spot): { edges: Edge[]; start: Start } | null {
    const b = this.best(s);
    if (b.t === Infinity) return null;
    const edges: Edge[] = [];
    for (let e = b.e; e >= 0; e = this.from[e]) edges.unshift(this.nav.edges[e]);
    return { edges, start: this.starts[b.src] };
  }
}

/** Seconds from any place to one goal, for every landing at once. */
export class Home {
  private h: Float64Array;
  constructor(readonly nav: Nav, private goals: Spot[]) {
    const E = nav.edges, run = nav.kit.run;
    this.h = new Float64Array(E.length).fill(Infinity);
    for (let pass = 0, moved = true; moved && pass < 12; pass++) {
      moved = false;
      for (let i = E.length - 1; i >= 0; i--) {
        const e = E[i], c = this.from(e.b, Number.isNaN(e.land) ? (e.l0 + e.l1) / 2 : e.land, run);
        if (c < this.h[i] - 1e-6) { this.h[i] = c; moved = true; }
      }
    }
  }
  from(l: Ledge, x: number, run = this.nav.kit.run): number {
    const v = l.swim ? run * 0.45 : run;
    let c = Infinity;
    for (const g of this.goals) if (g.l === l) c = Math.min(c, Math.abs(g.x - x) / v + g.extra);
    for (const e of l.out) {
      const go = x < e.l0 ? e.l0 - x : x > e.l1 ? x - e.l1 : 0;
      c = Math.min(c, go / v + e.t + this.h[e.i]);
    }
    return c;
  }
}

/** Every way of touching a thing at real position (x, y), given how close the body's centre must come. */
export function spotsFor(nav: Nav, x: number, y: number, rx: number, up: number, down: number, hops = true): Spot[] {
  const k = nav.kit, out: Spot[] = [], Y = y * k.gdir, tall = rise(k);
  // `up` and `down` are allowances for the centre being above/below the thing on screen.
  const a = k.gdir > 0 ? up : down, b = k.gdir > 0 ? down : up;
  for (const l of nav.ledges) {
    const ox = offX(l);
    const sx = Math.max(l.x0 + ox, Math.min(l.x1 + ox, x));
    if (Math.abs(sx - x) > rx) continue;
    const feet = l.y + offY(l, k) + (l.swim ? k.h * 0.62 : 0), c = feet - k.h / 2;
    if (c >= Y - a && c <= Y + b) { out.push({ l, x: sx - ox, extra: 0, do: 'stand' }); continue; }
    if (!hops) continue;
    const need = c - (Y + b);
    if (need > 0 && need < tall - 5 && !l.swim) out.push({ l, x: sx - ox, extra: 0.35, do: 'hop' });
    else if (l.oneway && c < Y - a && Math.abs(sx - x) < rx) {
      const u = nav.under(x, l.y + 8);
      if (u && u.y > Y - 10) out.push({ l, x: sx - ox, extra: 0.3 + Math.sqrt((2 * (Y - c)) / k.g), do: 'drop' });
    } else if (c < Y - a) for (const side of [0, 1]) {
      // Step off the end and catch it on the way past.
      const e = side ? l.x1 : l.x0;
      if ((side ? l.open1 : l.open0) && Math.abs(e + (side ? 1 : -1) * k.w - x) < rx + 8 && nav.under(x, Y)) { out.push({ l, x: e, extra: 0.3 + Math.sqrt((2 * (Y - c)) / k.g), do: 'drop' }); break; }
    }
  }
  return out;
}
