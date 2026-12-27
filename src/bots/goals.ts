import type { Player } from '../sim/types.ts';
import { CHARS } from '../sim/chars.ts';
import type { World } from '../sim/world.ts';
import type { Rng } from '../sim/rng.ts';
import { offX, spotsFor, type Home, type Ledge, type Nav, type Spot, type Trip } from './nav.ts';
import type { Sight } from './senses.ts';
import type { Nature, Skill } from './traits.ts';

export interface Goal {
  kind: 'core' | 'bank' | 'mug' | 'guard' | 'lurk' | 'pin' | 'flee';
  /** Core, player or spawn index it is about. */
  id: number;
  spot: Spot;
  score: number;
  /** Seconds it should take. */
  eta: number;
}
export interface Scene {
  w: World; p: Player; nav: Nav; trip: Trip; home: Home; skill: Skill; nature: Nature; rng: Rng;
  sights: Sight[]; old: Goal | null;
  /** Goals given up on for now, and rivals hit recently: key to tick it ends. */
  shun: Map<string, number>;
  here: Ledge | null;
  /** How much better a new goal must look than the one in hand. */
  keep: number;
  /** Stood here too long: anything close by hardly counts, unless it is the Save Point. */
  leave: boolean;
  /** Direction found to be blocked from here (0 for none). */
  shut: number;
}

export const saveSpots = (w: World, nav: Nav): Spot[] =>
  spotsFor(nav, w.save.x, w.save.y - 19, 12, 20 + nav.kit.h / 2, 20 + nav.kit.h / 2, false);

const quickest = (trip: Trip, spots: Spot[]): { spot: Spot; t: number } | null => {
  let best: Spot | null = null, bt = Infinity;
  for (const s of spots) { const t = trip.time(s); if (t < bt) { bt = t; best = s; } }
  return best && { spot: best, t: bt };
};

/** Weigh up everything worth doing by what it earns per second. */
export function choose(s: Scene): Goal | null {
  const { w, p, nav, trip, home, skill, nature, rng, sights } = s, k = nav.kit;
  const n = p.carrying, cap = CHARS[p.char].carry, lead = w.leader();
  const found: Goal[] = [];
  const put = (kind: Goal['kind'], id: number, spot: Spot, eta: number, score: number) => {
    if ((s.shun.get(kind + id) ?? 0) > w.tick) score *= 0.12;
    if (s.old && s.old.kind === kind && s.old.id === id) score *= s.keep;
    if (s.shut && spot.l === s.here && (spot.x + offX(spot.l) - p.x) * s.shut > 3) score *= 0.1;
    if (s.leave && kind !== 'bank' && spot.l === s.here && Math.abs(spot.x + offX(spot.l) - p.x) < 60) score *= 0.1;
    if (spot.l.sinking) score *= 0.2;
    found.push({ kind, id, spot, eta, score: score * (1 + (rng.next() * 2 - 1) * skill.whim) });
  };
  const late = 1 + (1 - skill.foresight) * 3;

  const bank = quickest(trip, saveSpots(w, nav));
  if (n > 0) {
    if (bank) {
      const rush = w.left < bank.t * 1.3 + n * 0.25 + 3 ? 12 / late : 1;
      put('bank', 0, bank.spot, bank.t + 0.25 * n, (rush * n * (1 + nature.nerves * n)) / (bank.t + 0.22 * n + 0.5));
    }
    if ((!bank || bank.t > 9) && w.active.length && p.pinCd < 5) {
      // No way home under these rules: get as near as they allow and pin them down.
      for (const l of nav.ledges) {
        const x = Math.max(l.x0 + offX(l), Math.min(l.x1 + offX(l), w.save.x)), dx = Math.abs(x - w.save.x);
        const dy = Math.abs(l.y * k.gdir - (k.gdir * k.h) / 2 - (w.save.y - 22));
        if (dx > 44 || dy > 175) continue;
        const spot: Spot = { l, x: x - offX(l), extra: 0, do: 'stand' }, t = trip.time(spot);
        if (t < Infinity) put('pin', 0, spot, t + p.pinCd, (n * skill.pin * 1.2) / (t + dx / 60 + Math.max(0, dy - 40) / 50 + 1 + p.pinCd));
      }
    }
  }
  if (n < cap) for (const c of w.cores) {
    if (c.age * 60 < skill.delay) continue;
    let x = c.x, y = c.y;
    if (c.loose && Math.abs(c.vx) + Math.abs(c.vy) > 20) {
      const u = nav.under(x + c.vx * 0.3, y * k.gdir);
      x = Math.max(8, Math.min(632, x + c.vx * 0.35));
      if (u) y = (u.y - 8) * k.gdir;
    }
    // Snatching it in mid-air was tried and does not work: only standing next to it will do.
    const q = quickest(trip, spotsFor(nav, x, y, k.w / 2 + 8, k.h / 2 + 9, k.h / 2 + 9, !((s.shun.get(`aircore${c.id}`) ?? 0) > w.tick)));
    if (!q) continue;
    const back = Math.min(home.from(q.spot.l, q.spot.x), 14);
    if (q.t + back + 0.8 > w.left / (0.5 + 0.5 * skill.foresight)) continue;
    let odds = 1;
    for (const r of sights) {
      if (r.id === p.id || r.down || r.carrying >= CHARS[w.players[r.id].char].carry) continue;
      const eta = (Math.abs(r.x - x) + Math.abs(r.y - y) * 1.5) / 145 + 0.15;
      if (eta < q.t) odds *= 1 - skill.foresight * nature.shy * Math.min(0.9, (q.t - eta) * 0.9 + 0.25);
      else if (eta < q.t + 0.5) odds *= 0.92;
    }
    const high = 1 + nature.heights * Math.max(-1, Math.min(1, (w.save.y - y - 90) / 90));
    put('core', c.id, q.spot, q.t, ((n + odds * high) / (q.t + back + 0.22 * (n + 1) + 0.5)) * (1 - nature.nerves * n));
  }
  for (const r of sights) {
    if (r.id === p.id || r.down || r.carrying === 0 || r.safe) continue;
    const q = quickest(trip, spotsFor(nav, r.x, r.y, k.w / 2 + 14, k.h / 2 + 12, k.h / 2 + 12));
    if (!q || q.t > 4) continue;
    // They will be home before I get there unless they are slower than me.
    const gone = Math.hypot(r.x - w.save.x, (r.y - w.save.y) * 1.4) / 140;
    const steal = p.char === 'null' && n < cap ? 1 : n < cap ? 0.5 : 0.15;
    const boss = lead && lead.id === r.id ? 0.25 : 0;
    const fresh = (s.shun.get(`hit${r.id}`) ?? 0) > w.tick ? 0.3 : 1;
    put('mug', r.id, q.spot, q.t, (fresh * nature.mug * (0.4 + 0.6 * skill.strike) * (steal + boss) * Math.min(1, 0.35 + gone / (q.t + 0.4))) / (q.t + 1.6 + (n ? 0.6 * n : 0)));
    if (nature.guard && bank && bank.t < gone + 0.6 && r.carrying > 0) {
      put('guard', r.id, bank.spot, bank.t, (nature.guard * (0.3 + boss) * skill.strike) / (Math.max(bank.t, gone) + 1.2));
    }
  }
  // Nothing doing: wander to where the next one is likely to turn up.
  w.level.coreSpawns.forEach((c, i) => {
    if (w.cores.some((q) => q.spawn === i)) return;
    const q = quickest(trip, spotsFor(nav, c.x, c.y, 30, 50, 50, false));
    if (!q) return;
    let crowd = 0;
    for (const r of sights) if (r.id !== p.id && !r.down) crowd += Math.max(0, 1 - Math.hypot(r.x - c.x, r.y - c.y) / 160);
    const high = 1 + nature.heights * Math.max(-1, Math.min(1, (w.save.y - c.y - 90) / 90));
    put('lurk', i, q.spot, q.t, (0.1 * high) / (1 + 0.35 * q.t + crowd));
  });
  // The ground is going: be somewhere else.
  if (s.here?.sinking) for (const l of nav.ledges) {
    if (l.sinking || l.x1 - l.x0 < 16) continue;
    const spot: Spot = { l, x: (l.x0 + l.x1) / 2, extra: 0, do: 'stand' }, t = trip.time(spot);
    if (t < Infinity) put('flee', l.id, spot, t, 3 / (t + 0.5));
  }
  let best: Goal | null = null;
  for (const g of found) if (!best || g.score > best.score) best = g;
  return best;
}
