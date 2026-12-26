import { WORLD_H, WORLD_W, type Vec } from './types.ts';
import { CHARS, GRAVITY } from './chars.ts';

/**
 * What the weakest rival can surely reach, worked out from geometry alone. Used by the crash to decide
 * which islands may drop. Numbers are Zip's single jump at the speed of Brick with full hands.
 */
const RISE = 65, JUMP = CHARS.zip.jump, APEX = (JUMP * JUMP) / (2 * GRAVITY), FALL_G = 1008, RUN = 104, STANDING_START = 11;
/** A core this far off a ledge can be had without leaving it for good. */
const LEAN = 26;
const HALF_BODY = 22, CORE_TOUCH = HALF_BODY + 9, SAVE_TOP = 40;

export interface Ground { id: number; x: number; w: number; y: number; h: number;
  /** Stops heads as well as feet. */
  solid?: boolean;
}
/** The upper letterbox bar: the last floor of reversed gravity. */
const TOP: Ground = { id: 0, x: 0, w: WORLD_W, y: -8, h: 8 };

/**
 * How far an island rides from where it rests. The whole archipelago shares one slow swell, so
 * neighbours never part by more than a jump.
 */
export function swell(age: number, s: { hx: number; hy: number; w: number }, panic: number): [number, number] {
  const ease = Math.min(1, age / 2);
  return [Math.sin(age * 0.45 + s.hy * SWAY) * (7 + 9 * panic) * ease, Math.sin(age * 0.9 + (s.hx + s.w / 2) * ROLL) * (3 + panic) * ease];
}
const SWAY = 0.006, ROLL = 0.007;
/** The most two islands can part at the height of the swell, sideways and up. The top bar never moves. */
const part = (a: Ground, b: Ground): [number, number] => a === TOP || b === TOP ? [0, 4]
  : [32 * Math.abs(Math.sin((Math.min(500, Math.abs(a.y - b.y)) * SWAY) / 2)), 8 * Math.abs(Math.sin((Math.min(440, Math.abs(a.x + a.w / 2 - b.x - b.w / 2)) * ROLL) / 2))];

/** Room to jump when nothing is overhead. */
const OPEN = Infinity;

/**
 * Widest gap that can be crossed while ending `rise` px higher (negative: lower), or -1. The two sides
 * may ride apart by `sway`, and the feet cannot get higher than `room` before the head meets something.
 */
export function hopGap(rise: number, sway: readonly [number, number] = [0, 0], room = OPEN): number {
  const top = Math.min(APEX, room), climb = Math.max(-160, rise) + sway[1];
  if (rise > RISE || (room < APEX && climb > top)) return -1;
  const up = (JUMP - Math.sqrt(Math.max(0, JUMP * JUMP - 2 * GRAVITY * Math.max(0, top)))) / GRAVITY;
  return Math.max(0, RUN * (up + Math.sqrt((2 * Math.max(0, top - climb)) / FALL_G)) - STANDING_START - sway[0]);
}
const gap = (a: Ground, b: Ground) => Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w));
const gapTo = (a: Ground, x: number) => Math.max(0, x - (a.x + a.w), a.x - x);

/** How high feet can rise off a between x0 and x1 before the head meets something solid. */
function headroom(all: readonly Ground[], a: Ground, x0: number, x1: number, dir: 1 | -1): number {
  let room = OPEN;
  for (const s of all) {
    if (!s.solid || s === a || s.x > Math.max(x0, x1) || s.x + s.w < Math.min(x0, x1)) continue;
    const r = dir > 0 ? a.y - s.y - s.h : s.y - a.y - a.h;
    if (r > 0) room = Math.min(room, r - 2 * HALF_BODY - 4);
  }
  return room;
}
function canHop(all: readonly Ground[], a: Ground, b: Ground, dir: 1 | -1): boolean {
  const d = gap(a, b), rise = dir > 0 ? a.y - b.y : b.y + b.h - a.y - a.h, sway = part(a, b);
  if (d > hopGap(rise, sway)) return false;
  const right = b.x > a.x;
  return !d || d <= hopGap(rise, sway, headroom(all, a, right ? a.x + a.w : a.x, right ? b.x : b.x + b.w, dir));
}

/** Is there room to stand here, on this face, without being off the stage or down among the ground? */
const usable = (a: Ground, dir: 1 | -1) => (dir > 0 ? a !== TOP && a.y >= 40 : a.y + a.h <= WORLD_H - 66);

/** Can a core floating at c be grabbed by someone who starts on a? */
const canGrab = (a: Ground, c: Vec, dir: 1 | -1) => {
  // Feet height needed so that the body just touches the core.
  const need = dir > 0 ? a.y - (c.y + HALF_BODY + CORE_TOUCH) : c.y - HALF_BODY - CORE_TOUCH - (a.y + a.h);
  const under = dir > 0 ? a.y >= c.y - 9 : a.y + a.h <= c.y + 9;
  return under && gapTo(a, c.x) <= hopGap(Math.max(need, 0));
};
/** With gravity reversed, can someone on the underside of a bank at the Save Point? */
const canBankFlipped = (all: readonly Ground[], a: Ground, save: Vec, home: Ground) => {
  const u = a.y + a.h;
  // The body has to fit between that underside and the ground the Save Point is on.
  const d = gapTo(a, save.x), room = d ? headroom(all, a, save.x < a.x ? a.x : a.x + a.w, save.x, -1) : OPEN;
  return u + 2 * HALF_BODY <= save.y + 2 && d <= hopGap(save.y - SAVE_TOP - 2 * HALF_BODY - u, part(a, home), room);
};

export class Reach {
  private readonly nodes: Ground[];
  private readonly down: boolean[][];
  private readonly up: boolean[][];
  constructor(private readonly grounds: readonly Ground[], private readonly save: Vec, private readonly saveId: number) {
    this.nodes = [...grounds, TOP];
    const link = (dir: 1 | -1) => this.nodes.map((a, i) => this.nodes.map((b, j) => i !== j && usable(a, dir) && usable(b, dir) && canHop(this.nodes, a, b, dir)));
    this.down = link(1); this.up = link(-1);
  }
  /** Add one more ground and see what changes, without redoing every pair. */
  with(g: Ground): Reach { return new Reach([...this.grounds, g], this.save, this.saveId); }

  private flood(start: number[], adj: boolean[][], backwards: boolean, skip: ReadonlySet<number>): boolean[] {
    const seen = this.nodes.map(() => false), todo = start.filter((i) => i >= 0 && !skip.has(i));
    for (const i of todo) seen[i] = true;
    while (todo.length) {
      const i = todo.pop()!;
      for (let j = 0; j < seen.length; j++) if (!seen[j] && !skip.has(j) && (backwards ? adj[j][i] : adj[i][j])) { seen[j] = true; todo.push(j); }
    }
    return seen;
  }
  /** Walk the graph, optionally as if some grounds were already gone. */
  survey(goneIds: readonly number[] = []): Survey {
    const { nodes } = this, skip = new Set(goneIds.map((id) => nodes.findIndex((n) => n.id === id))), top = nodes.length - 1;
    const home = nodes.findIndex((n) => n.id === this.saveId);
    const from = this.flood([home], this.down, false, skip), to = this.flood([home], this.down, true, skip);
    const bankers = nodes.map((n, i) => (home >= 0 && canBankFlipped(nodes, n, this.save, nodes[home]) ? i : -1));
    const upTo = this.flood(bankers, this.up, true, skip), upFrom = this.flood([top], this.up, false, skip);
    let cut = 0;
    nodes.forEach((n, i) => { if (!skip.has(i)) cut += (usable(n, 1) && !(from[i] && to[i]) ? 1 : 0) + (usable(n, -1) && !upTo[i] ? 1 : 0); });
    const normal = nodes.filter((n, i) => usable(n, 1) && from[i] && to[i]), flipped = nodes.filter((_, i) => usable(nodes[i], -1) && upTo[i] && upFrom[i]);
    // Grabbed over a hole, a core needs somewhere to come down with it. Upside down there is always the top bar.
    const lands = (n: Ground, c: Vec) => gapTo(n, c.x) <= LEAN || normal.some((b) => (b.x > n.x ? c.x < b.x + b.w && c.x > n.x : c.x > b.x && c.x < n.x) && canHop(nodes, n, b, 1));
    return { cut, canReach: (c) => normal.some((n) => canGrab(n, c, 1) && lands(n, c)) && flipped.some((n) => canGrab(n, c, -1)) };
  }
}
export interface Survey {
  /** Grounds that cannot be travelled between and the Save Point, counted for both directions of gravity. */
  cut: number;
  /** Is a core here reachable, and bankable afterwards, with gravity either way up? */
  canReach(c: Vec): boolean;
}
