import { WORLD_H, WORLD_W, type Vec } from './types.ts';

/**
 * What the weakest rival can surely reach, worked out from geometry alone. Used by the crash to decide
 * which islands may drop. Numbers are Zip's single jump at the speed of Brick with full hands.
 */
const RISE = 65, APEX = 68.8, UP_TIME = 0.391, FALL_G = 1008, RUN = 104, STANDING_START = 9;
const HALF_BODY = 22, CORE_TOUCH = HALF_BODY + 9, SAVE_TOP = 40;

export interface Ground { id: number; x: number; w: number; y: number; h: number; }
/** The upper letterbox bar: the last floor of reversed gravity. */
const TOP: Ground = { id: 0, x: 0, w: WORLD_W, y: -8, h: 8 };

/** Widest gap that can be crossed while ending `rise` px higher (negative: lower), or -1. */
export function hopGap(rise: number): number {
  return rise > RISE ? -1 : RUN * (UP_TIME + Math.sqrt((2 * (APEX - Math.max(-160, rise))) / FALL_G)) - STANDING_START;
}
const gap = (a: Ground, b: Ground) => Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w));
const gapTo = (a: Ground, x: number) => Math.max(0, x - (a.x + a.w), a.x - x);

const canHop = (a: Ground, b: Ground, dir: 1 | -1) =>
  gap(a, b) <= hopGap(dir > 0 ? a.y - b.y : b.y + b.h - a.y - a.h);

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
const canBankFlipped = (a: Ground, save: Vec) => {
  const u = a.y + a.h;
  // The body has to fit between that underside and the ground the Save Point is on.
  return u + 2 * HALF_BODY <= save.y + 2 && gapTo(a, save.x) <= hopGap(Math.max(0, save.y - SAVE_TOP - 2 * HALF_BODY - u));
};

export class Reach {
  private readonly nodes: Ground[];
  private readonly down: boolean[][];
  private readonly up: boolean[][];
  constructor(private readonly grounds: readonly Ground[], private readonly save: Vec, private readonly saveId: number) {
    this.nodes = [...grounds, TOP];
    const link = (dir: 1 | -1) => this.nodes.map((a, i) => this.nodes.map((b, j) => i !== j && usable(a, dir) && usable(b, dir) && canHop(a, b, dir)));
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
    const bankers = nodes.map((n, i) => (canBankFlipped(n, this.save) ? i : -1));
    const upTo = this.flood(bankers, this.up, true, skip), upFrom = this.flood([top], this.up, false, skip);
    let cut = 0;
    nodes.forEach((n, i) => { if (!skip.has(i)) cut += (usable(n, 1) && !(from[i] && to[i]) ? 1 : 0) + (usable(n, -1) && !upTo[i] ? 1 : 0); });
    const normal = nodes.filter((n, i) => usable(n, 1) && from[i] && to[i]), flipped = nodes.filter((_, i) => usable(nodes[i], -1) && upTo[i] && upFrom[i]);
    return { cut, canReach: (c) => normal.some((n) => canGrab(n, c, 1)) && flipped.some((n) => canGrab(n, c, -1)) };
  }
}
export interface Survey {
  /** Grounds that cannot be travelled between and the Save Point, counted for both directions of gravity. */
  cut: number;
  /** Is a core here reachable, and bankable afterwards, with gravity either way up? */
  canReach(c: Vec): boolean;
}
