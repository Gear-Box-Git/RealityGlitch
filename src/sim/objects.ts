import { WORLD_H, WORLD_W, type Core, type Crate } from './types.ts';
import type { World } from './world.ts';
import { CHARS } from './chars.ts';
import { carry, easeOffCrates, groundAt, liquidAt, moveBody, unstick } from './physics.ts';
import { gdirAt, gravityAt, gripAt, rateAt, slideAt, wrap } from './rules.ts';
import { hitPlayer } from './player.ts';
import { doubleOf } from './contact.ts';

const ELASTIC = 0.82;

export function stepCrates(w: World, base: number): void {
  for (const c of w.crates) {
    const x0 = c.x, y0 = c.y, dt = base * rateAt(w, c.x, c.y);
    const gdir = gdirAt(w, c.x, c.y), grip = gripAt(w, c.x, c.y);
    const liq = liquidAt(w, c);
    c.vy += gdir * gravityAt(w, c.x, c.y) * dt;
    if (liq && gdir > 0) c.vy = Math.max(-50, Math.min(40, (c.h * 0.55 - liq.depth) * 5));
    c.vy = Math.max(-480, Math.min(480, c.vy));
    const fell = c.vy * gdir, slide = slideAt(w, c.x, c.y);
    const r = moveBody(w, c, dt, gdir, false, c.id);
    unstick(w, c, gdir);
    easeOffCrates(w, c, c.id);
    c.grounded = r.hitY === gdir;
    c.groundId = c.grounded ? r.groundId : -1;
    if (c.grounded) {
      c.vx += (slide - c.vx) * (grip < 1 ? 0.012 : 0.18);
      c.angle += (Math.round(c.angle / (Math.PI / 2)) * (Math.PI / 2) - c.angle) * 0.25;
      if (fell > 90 && w.glitchAt('bounce', c.x, c.y)) c.vy = -gdir * fell * ELASTIC;
    } else { c.vx *= 0.995; c.angle += dt * (gdir < 0 ? -3 : 2) * (c.id % 2 ? 1 : -1); }
    hurt(w, c);
    // Whatever stands on a crate rides it.
    const dx = c.x - x0, dy = c.y - y0;
    if ((dx || dy) && Math.abs(dx) < 40 && Math.abs(dy) < 40) {
      for (const p of w.players) if (p.grounded && p.groundId === c.id) carry(w, p, dx, dy);
      for (const k of w.crates) if (k.grounded && k.groundId === c.id) carry(w, k, dx, dy);
    }
    if (c.y - c.h / 2 > WORLD_H) wrap(w, c);
    if (c.y > WORLD_H + 60) {
      const home = w.level.crates[c.id % w.level.crates.length];
      Object.assign(c, { x: home.x, y: 30, vx: 0, vy: 0, thrownBy: -1 });
    }
  }
}

/** A crate that Brick has thrown bowls over the first rival it meets. */
function hurt(w: World, c: Crate): void {
  if (c.thrownBy < 0) return;
  if (Math.abs(c.vx) < 150) { c.thrownBy = -1; return; }
  for (const p of w.players) {
    if (p.id === c.thrownBy || Math.abs(p.x - c.x) > (p.w + c.w) / 2 + 3 || Math.abs(p.y - c.y) > (p.h + c.h) / 2) continue;
    if (hitPlayer(w, w.players[c.thrownBy], p, Math.sign(c.vx) * 240, -p.gdir * 190, 0.6)) { c.vx *= -0.25; c.thrownBy = -1; return; }
  }
}

export function stepCores(w: World, base: number): void {
  const lost: Core[] = [];
  for (const c of w.cores) {
    c.age += base; c.lock = Math.max(0, c.lock - base);
    if (w.glitchAt('awake', c.x, c.y)) run(w, c, base);
    else c.fear = 0;
    if (c.loose && !roll(w, c, base * rateAt(w, c.x, c.y))) { lost.push(c); w.fx('corelost', c.x, c.y); continue; }
    if (c.lock > 0) continue;
    for (const p of w.players) {
      if (p.dead > 0 || p.stun > 0 || p.carrying >= CHARS[p.char].carry) continue;
      const d = doubleOf(w, p), near = (q: { x: number; y: number }) => Math.abs(q.x - c.x) < p.w / 2 + 11 && Math.abs(q.y - c.y) < p.h / 2 + 11;
      if (near(p) || (d && near(d))) {
        p.carrying++; p.stats.grabs++; lost.push(c);
        w.events.push({ type: 'grab', x: c.x, y: c.y, p: p.id });
        break;
      }
    }
  }
  if (lost.length) w.cores = w.cores.filter((c) => !lost.includes(c));
}

/** Physics of a core that is off its perch. Returns false when it has fallen out of the world. */
function roll(w: World, c: Core, dt: number): boolean {
  const gdir = gdirAt(w, c.x, c.y), icy = gripAt(w, c.x, c.y) < 1;
  c.vy = Math.max(-420, Math.min(420, c.vy + gdir * gravityAt(w, c.x, c.y) * 0.71 * dt));
  const b = { x: c.x, y: c.y, w: 10, h: 12, vx: c.vx, vy: c.vy };
  const was = b.vy, elastic = w.glitchAt('bounce', c.x, c.y);
  const r = moveBody(w, b, dt, gdir, false);
  unstick(w, b, gdir);
  if (b.y - b.h / 2 > WORLD_H) wrap(w, b);
  c.x = b.x; c.y = b.y;
  c.vx = r.hitX ? -c.vx * 0.5 : b.vx;
  c.vy = r.hitY ? (Math.abs(was) > 60 ? -was * (elastic ? 0.9 : 0.45) : 0) : b.vy;
  c.grounded = r.hitY === gdir;
  const slide = slideAt(w, c.x, c.y);
  if (c.grounded && c.fear <= 0) c.vx += (slide * 1.3 - c.vx) * (icy ? 0.01 : 0.1);
  const l = liquidAt(w, b);
  if (l) { c.vy = Math.max(-60, Math.min(40, (6 - l.depth) * 6)); c.grounded = true; }
  return c.y <= WORLD_H + 20 && c.x >= -20 && c.x <= WORLD_W + 20;
}

/** Cores awake: run from the nearest rival, hop walls, and double back when cornered. */
function run(w: World, c: Core, dt: number): void {
  if (!c.loose) { c.loose = true; c.spawn = -1; c.vy = -gdirAt(w, c.x, c.y) * 120; }
  c.runT = Math.max(0, c.runT - dt);
  let near = null, best = 105;
  for (const p of w.players) {
    const d = Math.hypot(p.x - c.x, (p.y - c.y) * 1.4);
    if (p.dead <= 0 && d < best) { best = d; near = p; }
  }
  if (near && c.fear <= 0) w.fx('scare', c.x, c.y);
  c.fear = near ? 1 : Math.max(0, c.fear - dt * 1.2);
  if (!c.fear || !c.grounded) return;
  const gdir = gdirAt(w, c.x, c.y);
  if (near && c.runT <= 0) c.runDir = c.x >= near.x ? 1 : -1;
  const x = c.x + c.runDir * 14, wall = !w.glitchAt('edges', c.x, c.y) && (x < 8 || x > WORLD_W - 8);
  const open = wall || w.glitchAt('edges', c.x, c.y) || groundAt(w, x, c.y + gdir * 6, gdir) || groundBelow(w, x, c.y, gdir);
  if (wall || !open) {
    // Nowhere left to go: leap back over whoever is chasing.
    c.runDir = -c.runDir as 1 | -1; c.runT = 0.9; c.vy = -gdir * 270; c.grounded = false;
  } else if (Math.abs(c.vx) < 6 && c.runT <= 0) c.vy = -gdir * 210;
  c.vx = c.runDir * 100;
}
function groundBelow(w: World, x: number, y: number, gdir: 1 | -1): boolean {
  if (gdir < 0) return true;
  return w.solids.some((s) => x > s.x && x < s.x + s.w && s.y > y && w.kindFor(s, x, y) !== null);
}
