import { WORLD_H, WORLD_W, type Body, type Solid } from './types.ts';
import type { World } from './world.ts';
import { gdirAt, wrap } from './rules.ts';

export interface MoveResult { hitX: -1 | 0 | 1; hitY: -1 | 0 | 1; groundId: number; }
export interface Block { x: number; y: number; w: number; h: number; oneway: boolean; id: number; }
/** Ground ids that are not solids, crates or critters. */
export const CEILING_ID = 0, ECHO_ID = -2;
/** From this size a pigeon can be stood on. */
export const PIGEON_STEP = 2.5;
/** Furthest a body moves between collision checks, so nothing can pass through a thin wall. */
const SUBSTEP = 7;

/** Everything a body can bump into right now, given the glitches where it stands. */
export function blocksFor(w: World, b: Body, skipId = -1): Block[] {
  const out: Block[] = [];
  for (const s of w.solids) {
    const k = w.kindFor(s, b.x, b.y);
    if (k === 'solid' || k === 'oneway') out.push({ x: s.x, y: s.y, w: s.w, h: s.h, oneway: k === 'oneway', id: s.id });
  }
  for (const c of w.crates) {
    // Afloat, a crate can be stood on but is no lid: swimmers come up past it.
    if (c.id !== skipId) out.push({ x: c.x - c.w / 2, y: c.y - c.h / 2, w: c.w, h: c.h, oneway: !!liquidAt(w, c), id: c.id });
  }
  for (const c of w.critters) {
    // Its back: the head sticks up in front of this.
    if (c.id !== skipId && c.scale >= PIGEON_STEP) {
      const h = c.h * PIGEON_BACK;
      out.push({ x: c.x - c.w * 0.42, y: c.gdir > 0 ? c.y + c.h / 2 - h : c.y - c.h / 2, w: c.w * 0.84, h, oneway: true, id: c.id });
    }
  }
  if (w.isActive('echo')) {
    for (const e of w.echoes) {
      if (!w.inPin(e.x, e.y) && !w.inPin(b.x, b.y)) out.push({ x: e.x - e.w / 2, y: e.y - e.h / 2, w: e.w, h: e.h, oneway: true, id: ECHO_ID });
    }
  }
  return out;
}
/** Height of the pigeon's back as a share of its full height. */
export const PIGEON_BACK = 0.72;

const hit = (b: Body, s: { x: number; y: number; w: number; h: number }, m = 0.01) =>
  b.x + b.w / 2 > s.x + m && b.x - b.w / 2 < s.x + s.w - m && b.y + b.h / 2 > s.y + m && b.y - b.h / 2 < s.y + s.h - m;

/** Move with collision, one axis at a time. `gdir` decides which face of a one-way platform holds you. */
export function moveBody(w: World, b: Body, dt: number, gdir: 1 | -1, dropThrough: boolean, skipId = -1): MoveResult {
  const res: MoveResult = { hitX: 0, hitY: 0, groundId: -1 };
  const blocks = blocksFor(w, b, skipId);
  const n = Math.max(1, Math.ceil((Math.max(Math.abs(b.vx), Math.abs(b.vy)) * dt) / SUBSTEP));
  for (let i = 0; i < n; i++) moveStep(w, b, dt / n, gdir, dropThrough, blocks, res);
  return res;
}

function moveStep(w: World, b: Body, dt: number, gdir: 1 | -1, dropThrough: boolean, blocks: Block[], res: MoveResult): void {
  // Horizontal: bodies already overlapping a block are left to unstick(), not snapped across it.
  const before = blocks.map((s) => !s.oneway && hit(b, s));
  const dx = b.vx * dt;
  b.x += dx;
  if (dx) {
    blocks.forEach((s, i) => {
      if (s.oneway || before[i] || !hit(b, s)) return;
      // Step over small lips instead of stopping dead.
      const lip = gdir > 0 ? b.y + b.h / 2 - s.y : s.y + s.h - (b.y - b.h / 2);
      if (lip > 0 && lip <= 5) { b.y -= gdir * lip; if (!blocks.some((q, j) => j !== i && !q.oneway && !before[j] && hit(b, q))) return; b.y += gdir * lip; }
      b.x = dx > 0 ? s.x - b.w / 2 : s.x + s.w + b.w / 2;
      res.hitX = dx > 0 ? 1 : -1;
      b.vx = 0;
    });
  }
  // Side walls of the frame, unless the edges are joined.
  if (b.x < b.w / 2 || b.x > WORLD_W - b.w / 2) {
    if (!w.glitchAt('edges', b.x, b.y)) {
      const side = b.x < b.w / 2 ? -1 : 1;
      b.x = side < 0 ? b.w / 2 : WORLD_W - b.w / 2;
      if (b.vx * side > 0) { b.vx = 0; res.hitX = side; }
    } else if ((b.x < 0 || b.x > WORLD_W) && !wrap(w, b)) res.hitX = b.x <= 0 ? -1 : 1;
  }

  const dy = b.vy * dt;
  const feet0 = b.y + (gdir * b.h) / 2;
  b.y += dy;
  for (const s of blocks) {
    if (!hit(b, s)) continue;
    if (s.oneway) {
      const face = gdir > 0 ? s.y : s.y + s.h;
      if (dropThrough || dy * gdir < 0 || (feet0 - face) * gdir > 2.5) continue;
      b.y = face - (gdir * b.h) / 2;
      res.hitY = gdir; res.groundId = s.id;
      b.vy = 0;
    } else {
      const down = dy > 0 || (dy === 0 && gdir > 0);
      const target = down ? s.y - b.h / 2 : s.y + s.h + b.h / 2;
      if (Math.abs(target - b.y) > Math.abs(dy) + 6) continue; // deeply embedded: unstick() handles it
      b.y = target;
      res.hitY = down ? 1 : -1;
      if ((down ? 1 : -1) === gdir) res.groundId = s.id;
      b.vy = 0;
    }
  }
  // The upper letterbox bar is solid, so reversed gravity always has a floor.
  if (b.y < b.h / 2) { b.y = b.h / 2; if (b.vy < 0) b.vy = 0; if (gdir < 0 || res.groundId < 0) res.hitY = -1; if (gdir < 0) res.groundId = CEILING_ID; }
}

/** Is the body inside a real wall or floor? Crates, echoes and one-way platforms do not count. */
export function embedded(w: World, b: Body, margin = 0.5): Solid | null {
  for (const s of w.solids) if (hit(b, s, margin) && w.kindFor(s, b.x, b.y) === 'solid') return s;
  return null;
}

/** If a body is inside a wall or floor, move it to the nearest free spot. Returns true when it had to move. */
export function unstick(w: World, b: Body, gdir: 1 | -1): boolean {
  const s = embedded(w, b);
  if (!s) return false;
  const x0 = b.x, y0 = b.y;
  const free = (x: number, y: number): boolean => {
    if (x < b.w / 2 || x > WORLD_W - b.w / 2 || y < b.h / 2 || y > WORLD_H + b.h) return false;
    b.x = x; b.y = y;
    const ok = !embedded(w, b);
    b.x = x0; b.y = y0;
    return ok;
  };
  // The four faces of the block first; "up" is the most natural way out.
  const up = gdir > 0 ? s.y - b.h / 2 : s.y + s.h + b.h / 2, down = gdir > 0 ? s.y + s.h + b.h / 2 : s.y - b.h / 2;
  const exits = [
    { x: x0, y: up, cost: Math.abs(up - y0) * 0.6 }, { x: x0, y: down, cost: Math.abs(down - y0) * 1.6 },
    { x: s.x - b.w / 2, y: y0, cost: x0 - s.x + b.w / 2 }, { x: s.x + s.w + b.w / 2, y: y0, cost: s.x + s.w - x0 + b.w / 2 },
  ].sort((p, q) => p.cost - q.cost);
  for (const e of exits) if (e.cost < 90 && free(e.x, e.y)) return leave(b, e.x, e.y);
  for (let r = 6; r < 420; r += 6) {
    for (let i = 0; i < 16; i++) {
      const a = -gdir * Math.PI / 2 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8);
      if (free(x0 + Math.cos(a) * r, y0 + Math.sin(a) * r)) return leave(b, x0 + Math.cos(a) * r, y0 + Math.sin(a) * r);
    }
  }
  return true;
}
function leave(b: Body, x: number, y: number): boolean {
  if (Math.abs(y - b.y) > 0.01) b.vy = 0; else b.vx = 0;
  b.x = x; b.y = y;
  return true;
}

/** Take a rider along with what it stands on, but never into a wall. */
export function carry(w: World, b: Body, dx: number, dy: number): void {
  const x0 = b.x, y0 = b.y, was = embedded(w, b);
  b.x += dx;
  if (!was && embedded(w, b)) b.x = x0;
  b.y += dy;
  if (!was && embedded(w, b)) b.y = y0;
}

/** Ease a body out of any crate it overlaps, so a crate never teleports or traps anyone. */
export function easeOffCrates(w: World, b: Body, selfId = -1): void {
  for (const c of w.crates) {
    if (c.id === selfId || Math.abs(c.x - b.x) >= (c.w + b.w) / 2 - 0.5 || Math.abs(c.y - b.y) >= (c.h + b.h) / 2 - 0.5) continue;
    const side = b.x === c.x ? (b.x < WORLD_W / 2 ? 1 : -1) : Math.sign(b.x - c.x);
    // Never against someone walking out by the other side: two crates could hold them there for good.
    if (b.vx * side < -20) continue;
    const x0 = b.x;
    b.x = Math.max(b.w / 2, Math.min(WORLD_W - b.w / 2, b.x + side * 2));
    if (embedded(w, b)) b.x = x0;
    if (b.x !== x0) continue;
    // Back to the wall: the crate gives way instead.
    const c0 = c.x;
    c.x = Math.max(c.w / 2, Math.min(WORLD_W - c.w / 2, c.x - side * 2));
    if (embedded(w, c)) c.x = c0;
  }
}

/** Resize a body about its feet. Growth waits for room, so nobody grows into a ceiling. */
export function resize(w: World, b: Body, nw: number, nh: number, gdir: 1 | -1): boolean {
  const old = { x: b.x, y: b.y, w: b.w, h: b.h };
  const feet = b.y + (gdir * b.h) / 2;
  b.w = nw; b.h = nh; b.y = feet - (gdir * nh) / 2;
  if (gdir > 0 && b.y < nh / 2) b.y = nh / 2;
  if (nw <= old.w || !embedded(w, b)) return true;
  // Growing beside a wall: shuffle away from it.
  for (const d of [3, -3]) { b.x = old.x + d; if (!embedded(w, b)) return true; }
  Object.assign(b, old);
  return false;
}

/** Is there anything to stand on just past x, for things that mind their step? */
export function groundAt(w: World, x: number, feet: number, gdir: 1 | -1 = gdirAt(w, x, feet)): boolean {
  if (gdir < 0 && feet < 4) return true;
  for (const s of w.solids) {
    if (x < s.x || x > s.x + s.w) continue;
    const k = w.kindFor(s, x, feet), face = gdir > 0 ? s.y : s.y + s.h;
    if (k && Math.abs(face - feet) < 14) return true;
  }
  return false;
}

/** The liquid a body is in, if any, with how deep its feet are below the surface. */
export function liquidAt(w: World, b: Body): { s: Solid; depth: number } | null {
  for (const s of w.solids) {
    if (b.x < s.x || b.x > s.x + s.w || w.kindFor(s, b.x, b.y) !== 'liquid') continue;
    const depth = b.y + b.h / 2 - s.y;
    if (depth > 0 && b.y - b.h / 2 < s.y + s.h) return { s, depth };
  }
  return null;
}
