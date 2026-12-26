import { WORLD_W, type Body, type Solid } from './types.ts';
import type { World } from './world.ts';

export interface MoveResult { hitX: -1 | 0 | 1; hitY: -1 | 0 | 1; groundId: number; }
export interface Block { x: number; y: number; w: number; h: number; oneway: boolean; id: number; }

/** Everything a body can bump into right now, given the glitches where it stands. */
export function blocksFor(w: World, b: Body, skipCrate = -1): Block[] {
  const out: Block[] = [];
  for (const s of w.solids) {
    const k = w.kindFor(s, b.x, b.y);
    if (k === 'solid' || k === 'oneway') out.push({ x: s.x, y: s.y, w: s.w, h: s.h, oneway: k === 'oneway', id: s.id });
  }
  for (const c of w.crates) {
    if (c.id !== skipCrate) out.push({ x: c.x - c.w / 2, y: c.y - c.h / 2, w: c.w, h: c.h, oneway: false, id: c.id });
  }
  if (w.isActive('echo')) {
    for (const e of w.echoes) {
      if (!w.inPin(e.x, e.y)) out.push({ x: e.x - e.w / 2, y: e.y - e.h / 2, w: e.w, h: e.h, oneway: true, id: -2 });
    }
  }
  return out;
}

const hit = (b: Body, s: Block) =>
  b.x + b.w / 2 > s.x + 0.01 && b.x - b.w / 2 < s.x + s.w - 0.01 && b.y + b.h / 2 > s.y + 0.01 && b.y - b.h / 2 < s.y + s.h - 0.01;

/** Move with collision, one axis at a time. `gdir` decides which face of a one-way platform holds you. */
export function moveBody(w: World, b: Body, dt: number, gdir: 1 | -1, dropThrough: boolean, skipCrate = -1): MoveResult {
  const res: MoveResult = { hitX: 0, hitY: 0, groundId: -1 };
  const blocks = blocksFor(w, b, skipCrate);
  // Horizontal: bodies already overlapping a block are left to unstick(), not snapped across it.
  const before = blocks.map((s) => !s.oneway && hit(b, s));
  const dx = b.vx * dt;
  b.x += dx;
  if (dx) {
    blocks.forEach((s, i) => {
      if (s.oneway || before[i] || !hit(b, s)) return;
      // Step over small lips instead of stopping dead.
      const lip = gdir > 0 ? b.y + b.h / 2 - s.y : s.y + s.h - (b.y - b.h / 2);
      if (lip > 0 && lip <= 5) { b.y -= gdir * lip; if (!blocks.some((q, j) => j !== i && !q.oneway && hit(b, q))) return; b.y += gdir * lip; }
      b.x = dx > 0 ? s.x - b.w / 2 : s.x + s.w + b.w / 2;
      res.hitX = dx > 0 ? 1 : -1;
      b.vx = 0;
    });
  }
  // Side walls of the frame.
  if (b.x < b.w / 2) { b.x = b.w / 2; if (b.vx < 0) { b.vx = 0; res.hitX = -1; } }
  if (b.x > WORLD_W - b.w / 2) { b.x = WORLD_W - b.w / 2; if (b.vx > 0) { b.vx = 0; res.hitX = 1; } }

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
  if (b.y < b.h / 2) { b.y = b.h / 2; if (b.vy < 0) b.vy = 0; res.hitY = -1; if (gdir < 0) res.groundId = 0; }
  return res;
}

/** If a body is inside something solid, slide it out by the shortest route, preferring "up". */
export function unstick(w: World, b: Body, gdir: 1 | -1, skipCrate = -1): boolean {
  for (let pass = 0; pass < 3; pass++) {
    const s = blocksFor(w, b, skipCrate).find((q) => !q.oneway && hit(b, q));
    if (!s) return pass > 0;
    const up = gdir > 0 ? b.y + b.h / 2 - s.y : s.y + s.h - (b.y - b.h / 2);
    const left = b.x + b.w / 2 - s.x, right = s.x + s.w - (b.x - b.w / 2);
    if (up <= Math.min(left, right) * 1.6 || s.w > 200) { b.y -= gdir * up; b.vy = 0; }
    else b.x += left < right ? -left : right;
  }
  return true;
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
