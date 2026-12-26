import { WORLD_H, WORLD_W, type Critter, type Solid } from './types.ts';
import type { World } from './world.ts';
import { carry, groundAt, liquidAt, moveBody, PIGEON_BACK, PIGEON_STEP, resize, unstick } from './physics.ts';
import { gdirAt, gravityAt, rateAt, slideAt, wrap } from './rules.ts';
import { hitPlayer } from './player.ts';

const W = 18, H = 14;
/** The scale error makes the pigeon this many times bigger. */
export const PIGEON_GIANT = 5.5;

export function makePigeon(w: World): Critter {
  const s = w.level.spawns[w.level.spawns.length - 1];
  return {
    id: w.id(), kind: 'pigeon', x: Math.max(20, Math.min(WORLD_W - 20, s.x + 36)), y: s.y - H / 2, w: W, h: H, vx: 0, vy: 0,
    facing: -1, gdir: 1, scale: 1, phase: 0, state: 'walk', stateT: 2, grounded: false, groundId: -1,
  };
}

const top = (c: Critter) => c.y + (c.gdir * c.h) / 2 - c.gdir * c.h * PIGEON_BACK;

export function stepCritters(w: World, base: number): void {
  for (const c of w.critters) {
    const dt = base * rateAt(w, c.x, c.y), x0 = c.x, top0 = top(c), g0 = c.gdir;
    grow(w, c, dt);
    const gdir = gdirAt(w, c.x, c.y);
    if (gdir !== c.gdir) { c.gdir = gdir; c.grounded = false; }
    think(w, c, dt);
    const liq = liquidAt(w, c);
    c.vy += gdir * gravityAt(w, c.x, c.y) * (c.state === 'flap' ? 0.45 : 1) * dt;
    if (liq && gdir > 0) c.vy = Math.max(-70, Math.min(50, (c.h * 0.3 - liq.depth) * 5));
    c.vy = Math.max(-420, Math.min(420, c.vy));
    const slide = slideAt(w, c.x, c.y) * 0.7;
    c.vx += slide;
    const r = moveBody(w, c, dt, gdir, false, c.id);
    if (r.hitX) { c.vx = 0; c.facing = -r.hitX as 1 | -1; } else c.vx -= slide;
    unstick(w, c, gdir);
    c.grounded = r.hitY === gdir || !!liq;
    c.groundId = c.grounded ? r.groundId : -1;
    if (c.scale >= PIGEON_STEP) giant(w, c);
    // Whoever stands on its back goes where it goes.
    const dx = c.x - x0, dy = top(c) - top0;
    if (g0 === c.gdir && Math.abs(dx) < 40) for (const p of w.players) if (p.grounded && p.groundId === c.id) carry(w, p, dx, dy);
    if (c.y - c.h / 2 > WORLD_H + 20 && !wrap(w, c)) flyIn(w, c);
  }
}

function grow(w: World, c: Critter, dt: number): void {
  const want = w.glitchAt('scale', c.x, c.y) ? PIGEON_GIANT : 1;
  if (c.scale === want) return;
  const was = c.scale, next = was < want ? Math.min(want, was + dt * 6) : Math.max(want, was - dt * 6);
  if (!resize(w, c, W * next, H * next, c.gdir)) return;
  c.scale = next;
  if (was < PIGEON_STEP && next >= PIGEON_STEP) w.fx('giant', c.x, c.y);
}

function think(w: World, c: Critter, dt: number): void {
  const big = c.scale >= PIGEON_STEP;
  c.stateT -= dt;
  if (c.state === 'flap') {
    c.phase += dt * 26;
    if (c.grounded && c.stateT < 0.5) { c.state = 'walk'; c.stateT = 1.5; }
    return;
  }
  // Small and nervous: it flutters off when somebody runs at it.
  if (!big && c.grounded) {
    const near = w.players.find((p) => p.dead <= 0 && Math.abs(p.x - c.x) < 26 && Math.abs(p.y - c.y) < 40 && Math.abs(p.vx) > 60);
    if (near) {
      c.state = 'flap'; c.stateT = 0.8; c.facing = near.x < c.x ? 1 : -1;
      if (!clearAhead(w, c, 30)) c.facing = -c.facing as 1 | -1;
      c.vx = c.facing * 85; c.vy = -c.gdir * 135; c.grounded = false;
      return;
    }
  }
  if (c.stateT <= 0) {
    if (c.state !== 'walk' || big) { c.state = 'walk'; c.stateT = w.rng.range(1.5, 4); if (!big && w.rng.next() < 0.3) c.facing = -c.facing as 1 | -1; }
    else { c.state = w.rng.next() < 0.6 ? 'peck' : 'idle'; c.stateT = w.rng.range(0.6, 1.4); }
  }
  if (!c.grounded) return;
  if (c.state !== 'walk') { c.vx = 0; return; }
  if (!clearAhead(w, c, big ? 26 : 9)) {
    c.facing = -c.facing as 1 | -1;
    if (!clearAhead(w, c, big ? 26 : 9)) { c.vx = 0; return; }
  }
  const v = big ? 52 : 24;
  c.vx = c.facing * v;
  c.phase += (dt * v) / (2.6 * c.scale);
}

function clearAhead(w: World, c: Critter, d: number): boolean {
  const x = c.x + c.facing * d;
  if (!w.glitchAt('edges', c.x, c.y) && (x < c.w / 2 || x > WORLD_W - c.w / 2)) return false;
  return groundAt(w, ((x % WORLD_W) + WORLD_W) % WORLD_W, c.y + (c.gdir * c.h) / 2, c.gdir);
}

/** A giant pigeon shoulders rivals and crates out of its way. Its back is safe. */
function giant(w: World, c: Critter): void {
  if (c.state !== 'walk' || !c.grounded) return;
  for (const p of w.players) {
    if (p.dead > 0 || p.invuln > 0 || p.stun > 0) continue;
    const ahead = (p.x - c.x) * c.facing, feet = p.y + (p.gdir * p.h) / 2;
    if (ahead < 0 || ahead > c.w * 0.42 + p.w / 2 || Math.abs(p.y - c.y) > (c.h + p.h) / 2 - 2) continue;
    if ((feet - top(c)) * c.gdir < 12) continue;
    if (hitPlayer(w, null, p, c.facing * 230, -c.gdir * 230, 0.4)) {
      // Long enough to get out from in front, or it would pin people in a corner.
      p.invuln = 2;
      w.fx('boop', p.x, p.y, p.id);
    }
  }
  for (const k of w.crates) {
    if ((k.x - c.x) * c.facing > 0 && Math.abs(k.x - c.x) < c.w * 0.4 + k.w / 2 && Math.abs(k.y - c.y) < (c.h + k.h) / 2 - 2) k.vx = c.facing * 120;
  }
}

/** Lost down a hole: it flies back in over the widest ground left. */
function flyIn(w: World, c: Critter): void {
  const s = w.solids.filter((q): q is Solid => !q.gone && q.kind !== 'liquid' && q.fallIn === Infinity && q.x + q.w > 40 && q.x < WORLD_W - 40).sort((a, b) => b.w - a.w)[0];
  const x = s ? (Math.max(0, s.x) + Math.min(WORLD_W, s.x + s.w)) / 2 : WORLD_W / 2;
  Object.assign(c, { x, y: c.h / 2 + 2, vx: 0, vy: 0, state: 'flap', stateT: 0.8, grounded: false });
}
