import { WORLD_H, WORLD_W, type Core, type Solid, type Vec } from './types.ts';
import type { World } from './world.ts';
import { Reach, type Ground } from './reach.ts';

/** How long an island cracks and shakes before it lets go. */
export const CRACK_SECONDS = 1.5;
/** Islands that always survive, the Save Point's included. */
const KEEP = 4;
const RISER_W = 84, CORE_LIFT = 24, MIN_SPOTS = 3;

export interface CrashState {
  /** Seconds since the crash. */
  age: number;
  nextFall: number;
  nextRise: number;
  /** Where cores may appear now. All reachable with gravity either way up. */
  spots: Vec[];
}

/** The last minute: wide floors split into drifting islands that crack and drop, while a few new ones rise. */
export function startCrash(w: World): void {
  w.crash = { age: 0, nextFall: 4.5, nextRise: 11, spots: [] };
  const inside = (s: Solid) => w.solids.some((q) => q !== s && !q.gone && q.kind !== 'liquid' && s.x >= q.x && s.x + s.w <= q.x + q.w && s.y >= q.y && s.y + s.h <= q.y + q.h);
  for (const s of [...w.solids]) {
    if (s.gone) continue;
    if (s.kind === 'liquid') { s.fallIn = 1.2; continue; } // the water drains away
    // Steps under the surface go with it; things buried in a floor were never seen.
    if (inside(s) || s.y > WORLD_H - 25) { s.gone = true; continue; }
    const x0 = Math.max(0, s.x), x1 = Math.min(WORLD_W, s.x + s.w), width = x1 - x0;
    if (width <= 130) { s.island = true; s.hx = s.x; s.hy = s.y; continue; }
    const n = Math.max(2, Math.round(width / 118)), gap = 26, cw = (width - gap * (n - 1)) / n;
    for (let i = 0; i < n; i++) w.addSolid({ x: x0 + i * (cw + gap), y: s.y, w: cw, h: s.h, kind: s.kind, mat: s.mat }).island = true;
    s.gone = true;
  }
  holdSave(w);
  // Draining water and new gaps can cut a level in two: send up stepping stones until it is whole.
  for (let i = 0; i < 5 && deficit(w, reach(w)) > 0; i++) if (!raise(w, true)) break;
  refresh(w);
}

export function stepCrash(w: World, dt: number): void {
  const c = w.crash!;
  c.age += dt;
  holdSave(w);
  // 0 at the crash, 1 when the clock runs out.
  const panic = Math.min(1, c.age / Math.max(1, c.age + w.left));
  c.nextFall -= dt; c.nextRise -= dt;
  if (c.nextFall <= 0 && w.left > 2) { c.nextFall = 4.2 - 2.6 * panic; crackOne(w); refresh(w); }
  if (c.nextRise <= 0 && w.left > 6) { c.nextRise = 8 - 2 * panic; if (standing(w).length < 14) raise(w, false); }
  for (const s of w.solids) {
    if (s.gone || !(s.island || s.fallIn < Infinity)) continue;
    if (w.inPin(s.x + s.w / 2, s.y)) { s.vx = s.vy = 0; continue; }
    s.fallIn -= dt;
    if (s.fallIn <= 0) {
      if (s.island && s.fallIn + dt > 0) w.events.push({ type: 'islandfall', x: s.x + s.w / 2, y: s.y });
      s.vx = 0; s.vy = Math.min(320, s.vy + (s.island ? 260 : 70) * dt);
      continue;
    }
    const [dx, dy] = drift(c.age, s, panic);
    s.vx = (s.hx + dx - s.x) * 2;
    s.vy = Math.max(-95, Math.min(95, (s.hy + dy - s.y) * 2.4));
  }
  if (Math.floor(c.age * 2) !== Math.floor((c.age - dt) * 2)) refresh(w);
  for (const k of w.cores) if (!k.loose) glide(k, c.spots, dt);
}

/** The whole archipelago rides one slow swell, so neighbours never part by more than a jump. */
function drift(age: number, s: Solid, panic: number): [number, number] {
  const ease = Math.min(1, age / 2), at = (s.hx + s.w / 2) * 0.007;
  return [Math.sin(age * 0.45 + s.hy * 0.006) * (7 + 9 * panic) * ease, Math.sin(age * 0.9 + at) * (3 + panic) * ease];
}

const standing = (w: World): Solid[] => w.solids.filter((s) => s.island && !s.gone && s.fallIn === Infinity);
const ground = (s: Solid): Ground => ({ id: s.id, x: s.hx, w: s.w, y: s.hy, h: s.h });
function reach(w: World): Reach {
  const home = w.solids.find((s) => s.id === w.save.solidId);
  // The Save Point drifts with its island; measure it where the island rests.
  const at = home ? { x: w.save.x + home.hx - home.x, y: home.hy } : w.save;
  return new Reach(standing(w).map(ground), at, w.save.solidId);
}
/** 0 when every island can be travelled to and from the Save Point and enough of the level's core spawns are in reach. */
function deficit(w: World, r: Reach, gone: readonly number[] = []): number {
  const v = r.survey(gone);
  let n = 0;
  for (const c of w.level.coreSpawns) if (v.canReach(c) && ++n >= 2) break;
  return v.cut + (2 - n) * 2;
}

/** Pick an island that nobody needs and start it cracking. */
function crackOne(w: World): void {
  const all = standing(w);
  if (all.length <= KEEP) return;
  const r = reach(w), now = deficit(w, r);
  for (const s of w.rng.shuffle(all.filter((q) => q.id !== w.save.solidId))) {
    // Whatever is stacked on it goes too.
    const set = [s, ...all.filter((q) => q.w < 60 && Math.abs(q.hy + q.h - s.hy) < 4 && q.hx < s.hx + s.w && q.hx + q.w > s.hx)];
    if (set.some((q) => q.id === w.save.solidId) || deficit(w, r, set.map((q) => q.id)) > now) continue;
    for (const q of set) q.fallIn = CRACK_SECONDS;
    w.events.push({ type: 'islandcrack', x: s.x + s.w / 2, y: s.y });
    return;
  }
}

/** Bring a new island up from below, to where it mends the most or, if nothing is broken, where there is room. */
function raise(w: World, mend: boolean): boolean {
  const all = standing(w), r = reach(w), base = deficit(w, r);
  let best: { x: number; y: number } | null = null, bestScore = mend ? 0 : -Infinity;
  const consider = (x: number, y: number) => {
    if (all.some((s) => x < s.hx + s.w + 14 && x + RISER_W > s.hx - 14 && y < s.hy + s.h + 46 && y + 8 > s.hy - 46)) return;
    const d = deficit(w, r.with({ id: -9, x, w: RISER_W, y, h: 8 }));
    if (!mend && d > base) return;
    // Mending comes first; then stay near the middle, or near nobody.
    const near = Math.min(...all.map((s) => Math.hypot(s.hx + s.w / 2 - x - RISER_W / 2, s.hy - y)));
    const score = (base - d) * 1000 + (mend ? -Math.abs(x + RISER_W / 2 - WORLD_W / 2) * 0.1 : Math.min(near, 110));
    if (score > bestScore && (!mend || d < base)) { bestScore = score; best = { x, y }; }
  };
  if (mend) for (let y = 54; y <= 286; y += 8) for (let x = 4; x <= WORLD_W - RISER_W - 4; x += 16) consider(x, y);
  else for (let i = 0; i < 40; i++) consider(w.rng.range(4, WORLD_W - RISER_W - 4), Math.round(w.rng.range(94, 280)));
  const at = best as { x: number; y: number } | null;
  if (!at) return false;
  const s = w.addSolid({ x: at.x, y: WORLD_H + 40, w: RISER_W, h: 8, kind: 'oneway', mat: 'metal' });
  s.island = true; s.hx = at.x; s.hy = at.y;
  w.events.push({ type: 'islandrise', x: at.x + RISER_W / 2, y: at.y });
  return true;
}

/** The Save Point always stands on something that is staying. */
function holdSave(w: World): void {
  const ok = (id: number) => w.solids.some((s) => s.id === id && s.island && !s.gone && s.fallIn === Infinity);
  if (ok(w.save.solidId)) return;
  w.anchorSave();
  if (ok(w.save.solidId)) return;
  const inset = (s: Solid) => Math.max(s.x + Math.min(20, s.w / 2), Math.min(s.x + s.w - Math.min(20, s.w / 2), w.save.x));
  const far = (s: Solid) => Math.hypot(inset(s) - w.save.x, s.y - w.save.y) + (s.w < 50 || s.y > WORLD_H ? 400 : 0);
  const near = standing(w).filter((s) => s.y > 44).sort((a, b) => far(a) - far(b))[0];
  if (near) Object.assign(w.save, { x: inset(near), y: near.y, solidId: near.id });
}

/** Work out where cores can still be collected: the level's own spawns first, then above the islands. */
function refresh(w: World): void {
  const v = reach(w).survey();
  const spots = w.level.coreSpawns.filter((c) => v.canReach(c)).map((c) => ({ ...c }));
  if (spots.length < MIN_SPOTS + 2) {
    for (const s of standing(w)) {
      const c = { x: s.hx + s.w / 2, y: s.hy - CORE_LIFT };
      if (c.y > 20 && s.id !== w.save.solidId && v.canReach(c) && !spots.some((q) => Math.hypot(q.x - c.x, q.y - c.y) < 40)) spots.push(c);
    }
  }
  w.crash!.spots = spots.length ? spots : [{ x: w.save.x, y: w.save.y - 60 }];
}

/** A floating core whose platform is gone slides through the air to the nearest place it can be reached. */
function glide(c: Core, spots: Vec[], dt: number): void {
  const to = spots.reduce((a, b) => (Math.hypot(b.x - c.x, b.y - c.y) < Math.hypot(a.x - c.x, a.y - c.y) ? b : a));
  const d = Math.hypot(to.x - c.x, to.y - c.y);
  if (d < 1) return;
  const k = Math.min(1, (42 * dt) / d);
  c.x += (to.x - c.x) * k; c.y += (to.y - c.y) * k;
}
