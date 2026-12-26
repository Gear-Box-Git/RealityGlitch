import type { Player } from '../sim/types.ts';
import type { World } from '../sim/world.ts';
import type { Nav } from './nav.ts';
import { CHARS } from '../sim/chars.ts';
import type { Sight } from './senses.ts';

/** Press the special now, with the stick pushed this way (screen space). `worth` is 0..1. */
export interface Strike { x: number; y: number; worth: number; at: number; }

const DIAG = Math.SQRT1_2;
const WAYS = [[1, 0], [-1, 0], [DIAG, DIAG], [DIAG, -DIAG], [-DIAG, DIAG], [-DIAG, -DIAG], [0, 1], [0, -1]];

/** Is there something to land on around here? */
export const footing = (nav: Nav, x: number, y: number): boolean => {
  const l = nav.under(x, y * nav.kit.gdir);
  return !!l && !l.sinking;
};

/** The best opening for this rival's special move against somebody, if there is one this instant. */
export function opening(w: World, p: Player, nav: Nav, sights: Sight[]): Strike | null {
  let best: Strike | null = null;
  const lead = w.leader(), sc = p.scale;
  const take = (x: number, y: number, worth: number, at: number) => { if (!best || worth > best.worth) best = { x, y, worth, at }; };
  for (const q of sights) {
    if (q.id === p.id || q.down || q.safe) continue;
    const big = w.players[q.id].scale;
    const dx = q.x - p.x, dy = q.y - p.y;
    if (Math.abs(dx) > 130 || Math.abs(dy) > 110) continue;
    const home = Math.abs(q.x - w.save.x) < 90 && Math.abs(q.y - w.save.y) < 80;
    const worth = (q.carrying > 0 ? 0.75 + 0.1 * q.carrying : 0.12) + (lead?.id === q.id ? 0.12 : 0) + (home && q.carrying ? 0.15 : 0);
    if (p.char === 'vex') {
      for (const [ux, uy] of WAYS) {
        const along = dx * ux + dy * uy, off = Math.abs(dx * uy - dy * ux);
        if (along < 16 || along > 92 || off > 17 * big) continue;
        if (uy * p.gdir > 0.5 && p.grounded) continue;
        if (footing(nav, Math.max(8, Math.min(632, p.x + ux * 95)), p.y + uy * 70)) take(ux, uy, worth - Math.abs(uy) * 0.1, q.id);
      }
    } else if (p.char === 'brick') {
      const d = Math.sign(dx) || p.facing, nx = dx + (q.vx - p.vx) * 0.14, ny = dy + (q.vy - p.vy) * 0.1;
      if (Math.abs(nx - 24 * d * sc) < 24 * sc + 7 * big - 3 && Math.abs(ny) < 22 * sc + 22 * big - 6) {
        // Swings first at whoever comes for what he is carrying.
        const guard = p.carrying > 0 && (q.vx - p.vx) * d < -40 ? 0.45 : 0;
        take(d, 0, worth + 0.15 + guard, q.id);
      }
    } else if (p.char === 'zip') {
      const ny = (dy * p.gdir) + ((q.vy - p.vy) * p.gdir) * 0.06;
      // Best from above: the board kicks down.
      if (Math.abs(dx + (q.vx - p.vx) * 0.06) < 24 * sc + 7 * big - 4 && Math.abs(ny - 26 * sc) < 24 * sc + 22 * big - 6) take(Math.sign(dx) || p.facing, 0, worth - (p.grounded ? 0.2 : -0.1), q.id);
    } else if (q.carrying > 0 && p.carrying < CHARS.null.carry) {
      for (const [ux, uy] of WAYS) {
        const along = Math.max(0, Math.min(84, dx * ux + dy * uy));
        if (along < 8 || Math.hypot(dx - ux * along, (dy - uy * along) * 0.6) > 14 * Math.max(1, big)) continue;
        if (footing(nav, Math.max(14, Math.min(626, p.x + ux * 84)), p.y + uy * 84)) take(ux, uy, worth + 0.2, q.id);
      }
    }
  }
  if (p.char === 'brick') for (const c of w.crates) {
    // A crate in front and somebody further along the same line.
    const d = Math.sign(c.x - p.x);
    if (!d || Math.abs(c.x - p.x - 24 * d * sc) > 20 * sc + c.w / 2 || Math.abs(c.y - p.y) > 30 * sc) continue;
    for (const q of sights) {
      if (q.id === p.id || q.down || q.safe || (q.x - c.x) * d < 20 || (q.x - c.x) * d > 200 || Math.abs(q.y - c.y) > 34) continue;
      take(d, 0, q.carrying ? 0.5 : 0.25, q.id);
    }
  }
  return best;
}

/** Somebody bearing down on a carrier: who, or null. */
export function threat(p: Player, sights: Sight[]): Sight | null {
  if (!p.carrying || p.invuln > 0) return null;
  for (const q of sights) {
    if (q.id === p.id || q.down) continue;
    const dx = q.x - p.x, dy = q.y - p.y;
    if (Math.abs(dx) > 75 || Math.abs(dx) < 12 || Math.abs(dy) > 34) continue;
    if ((q.vx - p.vx) * Math.sign(dx) < -70 || (q.act && Math.abs(dx) < 60)) return q;
  }
  return null;
}
