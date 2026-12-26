import { WORLD_H, WORLD_W, type Core } from './types.ts';
import type { World } from './world.ts';
import { CHARS, GRAVITY } from './chars.ts';
import { liquidAt, moveBody, unstick } from './physics.ts';

export function stepCrates(w: World, dt: number): void {
  for (const c of w.crates) {
    const gdir = w.glitchAt('gravity', c.x, c.y) ? -1 : 1;
    const liq = liquidAt(w, c);
    c.vy += gdir * GRAVITY * dt;
    if (liq) c.vy = Math.max(-50, Math.min(40, (c.h * 0.55 - liq.depth) * 5));
    c.vy = Math.max(-480, Math.min(480, c.vy));
    const r = moveBody(w, c, dt, gdir, false, c.id);
    unstick(w, c, gdir, c.id);
    c.grounded = r.hitY === gdir;
    if (c.grounded) { c.vx *= 0.82; c.angle += (Math.round(c.angle / (Math.PI / 2)) * (Math.PI / 2) - c.angle) * 0.25; }
    else { c.vx *= 0.995; c.angle += dt * (gdir < 0 ? -3 : 2) * (c.id % 2 ? 1 : -1); }
    if (c.y > WORLD_H + 60) {
      const home = w.level.crates[c.id % w.level.crates.length];
      Object.assign(c, { x: home.x, y: 30, vx: 0, vy: 0 });
    }
  }
}

export function stepCores(w: World, dt: number): void {
  const lost: Core[] = [];
  for (const c of w.cores) {
    c.age += dt; c.lock = Math.max(0, c.lock - dt);
    if (c.loose) {
      const gdir = w.glitchAt('gravity', c.x, c.y) ? -1 : 1;
      c.vy = Math.max(-420, Math.min(420, c.vy + gdir * 640 * dt));
      const b = { x: c.x, y: c.y, w: 10, h: 12, vx: c.vx, vy: c.vy };
      const was = b.vy;
      const r = moveBody(w, b, dt, gdir, false);
      unstick(w, b, gdir);
      c.x = b.x; c.y = b.y;
      c.vx = r.hitX ? -c.vx * 0.5 : b.vx;
      c.vy = r.hitY ? (Math.abs(was) > 60 ? -was * 0.45 : 0) : b.vy;
      if (r.hitY) c.vx *= 0.9;
      const l = liquidAt(w, b);
      if (l) c.vy = Math.max(-60, Math.min(40, (6 - l.depth) * 6));
      if (c.y > WORLD_H + 20 || c.x < -20 || c.x > WORLD_W + 20) { lost.push(c); continue; }
    }
    if (c.lock > 0) continue;
    for (const p of w.players) {
      if (p.dead > 0 || p.stun > 0 || p.carrying >= CHARS[p.char].carry) continue;
      if (Math.abs(p.x - c.x) < p.w / 2 + 11 && Math.abs(p.y - c.y) < p.h / 2 + 11) {
        p.carrying++; p.stats.grabs++; lost.push(c);
        w.events.push({ type: 'grab', x: c.x, y: c.y, p: p.id });
        break;
      }
    }
  }
  if (lost.length) w.cores = w.cores.filter((c) => !lost.includes(c));
}
