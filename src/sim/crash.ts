import type { World } from './world.ts';

/** The last minute: wide floors split into islands that bob, then drop one by one. */
export function startCrash(w: World): void {
  for (const s of [...w.solids]) {
    if (s.kind === 'liquid') continue;
    if (s.w <= 130) { s.island = true; s.hx = s.x; s.hy = s.y; continue; }
    const n = Math.max(2, Math.round(s.w / 118));
    const gap = 26, cw = (s.w - gap * (n - 1)) / n;
    for (let i = 0; i < n; i++) {
      const isl = w.addSolid({ x: s.x + i * (cw + gap), y: s.y, w: cw, h: Math.min(s.h, 44), kind: s.kind, mat: s.mat });
      isl.island = true;
    }
    s.gone = true;
  }
  // The Save Point keeps its own ground.
  w.anchorSave();
  if (w.save.solidId < 0) {
    const near = w.solids.filter((s) => s.island && !s.gone).sort((a, b) => Math.hypot(a.x + a.w / 2 - w.save.x, a.y - w.save.y) - Math.hypot(b.x + b.w / 2 - w.save.x, b.y - w.save.y))[0];
    w.save.x = Math.max(near.x + 20, Math.min(near.x + near.w - 20, w.save.x)); w.save.y = near.y; w.save.solidId = near.id;
  }
  const order = w.rng.shuffle(w.solids.filter((s) => s.island && !s.gone && s.id !== w.save.solidId));
  // About half of them fall over the minute.
  order.slice(0, Math.floor(order.length * 0.5)).forEach((s, i, a) => { s.fallIn = 10 + (i / a.length) * 40; });
}

export function stepCrash(w: World, dt: number): void {
  const t = w.length - w.left;
  for (const s of w.solids) {
    if (!s.island || s.gone) continue;
    if (w.inPin(s.x + s.w / 2, s.y)) { s.vx = s.vy = 0; continue; }
    s.fallIn -= dt;
    if (s.fallIn <= 0) {
      if (s.fallIn + dt > 0) w.events.push({ type: 'islandfall', x: s.x + s.w / 2, y: s.y });
      s.vx = 0; s.vy = Math.min(320, s.vy + 260 * dt);
      continue;
    }
    // Ease towards a slow bob around the rest position.
    const ty = s.hy + Math.sin(t * 0.9 + s.id * 1.7) * 5, tx = s.hx + Math.sin(t * 0.5 + s.id) * 4;
    s.vx = (tx - s.x) * 2; s.vy = (ty - s.y) * 2;
  }
}
