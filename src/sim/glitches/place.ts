import type { Solid, Vec } from '../types.ts';
import type { World } from '../world.ts';
import type { GlitchDef } from './def.ts';

const HOP_EVERY = 7, HOP_TELL = 2, MISS_EVERY = 1.7, MISS_TELL = 1.3, MISS_FOR = 3.4;

/** Ground that will hold the Save Point at this spot, or at a nudge to the side of it. */
function footing(w: World, v: Vec): { x: number; y: number; s: Solid } | null {
  let best: { x: number; y: number; s: Solid } | null = null, off = 46;
  for (const s of w.solids) {
    if (s.gone || s.kind === 'liquid' || s.fallIn !== Infinity || s.missing > 0 || s.missIn !== Infinity || s.w < 40 || Math.abs(s.y - v.y) > 14) continue;
    const x = Math.max(s.x + 18, Math.min(s.x + s.w - 18, v.x));
    if (Math.abs(x - v.x) < off) { off = Math.abs(x - v.x); best = { x, y: s.y, s }; }
  }
  return best;
}
function moveSave(w: World, v: Vec): boolean {
  const f = footing(w, v);
  if (!f) return false;
  if (Math.abs(f.x - w.save.x) > 1 || Math.abs(f.y - w.save.y) > 1) w.fx('savehop', f.x, f.y);
  w.save.x = f.x; w.save.y = f.y; w.save.solidId = f.s.id;
  return true;
}
function pickHop(w: World): Vec | null {
  const at = [w.level.save, ...w.level.saveAlts].map((v) => footing(w, v)).filter((f) => f && Math.hypot(f.x - w.save.x, f.y - w.save.y) > 50);
  const f = at.length ? w.rng.pick(at)! : null;
  return f && { x: f.x, y: f.y };
}

const holds = (s: Solid, v: Vec | null) => !!v && Math.abs(s.hy - v.y) < 14 && v.x > s.x - 18 && v.x < s.x + s.w + 18;
/** Platforms that may drop out: never the main ground, the Save Point's footing now, next or at home, or a falling island. */
const canMiss = (w: World, s: Solid) =>
  !s.gone && s.kind !== 'liquid' && s.w <= 260 && s.y < 270 && s.id !== w.save.solidId && s.fallIn === Infinity
  && !holds(s, w.saveNext) && !holds(s, w.level.save);

/** Glitches in the place itself. */
export const PLACE: GlitchDef[] = [
  { id: 'awake', caption: 'CORES AWAKE', hint: 'THE CORES RUN AWAY. CORNER THEM', end(w) { for (const c of w.cores) { c.fear = 0; c.runT = 0; } } },
  {
    id: 'lost', caption: 'SAVE POINT LOST', hint: 'IT KEEPS MOVING. A PIN HOLDS IT',
    start(w) { w.saveHopIn = 3; w.saveNext = null; },
    step(w, dt) {
      if (w.inPin(w.save.x, w.save.y - 18)) return;
      w.saveHopIn -= dt;
      if (w.saveHopIn <= HOP_TELL && !w.saveNext) w.saveNext = pickHop(w);
      if (w.saveHopIn > 0) return;
      w.saveHopIn += HOP_EVERY;
      if (w.saveNext) moveSave(w, w.saveNext);
      w.saveNext = null;
    },
    end(w) { w.saveHopIn = Infinity; w.saveNext = null; moveSave(w, w.level.save); },
  },
  {
    id: 'missing', caption: 'MAP NOT LOADED', hint: 'PLATFORMS DROP OUT. KEEP MOVING',
    start(w) { w.missTimer = 0.4; },
    step(w, dt) {
      w.missTimer -= dt;
      for (const s of w.solids) {
        if (s.missing > 0) {
          s.missing -= dt;
          // The Save Point may have had to move here.
          if (s.missing <= 0 || s.id === w.save.solidId) { s.missing = 0; w.fx('loaded', s.x + s.w / 2, s.y); }
        } else if (s.missIn !== Infinity) {
          s.missIn -= dt;
          if (s.id === w.save.solidId) s.missIn = Infinity;
          else if (s.missIn <= 0) { s.missIn = Infinity; s.missing = MISS_FOR; w.fx('missing', s.x + s.w / 2, s.y); }
        }
      }
      if (w.missTimer <= 0) {
        w.missTimer = MISS_EVERY;
        const can = w.solids.filter((s) => canMiss(w, s)), out = can.filter((s) => s.missing > 0 || s.missIn !== Infinity);
        const free = can.filter((s) => !out.includes(s));
        // At least half the platforms are always there.
        if (free.length && out.length < can.length / 2) w.rng.pick(free).missIn = MISS_TELL;
      }
    },
    end(w) { for (const s of w.solids) { s.missing = 0; s.missIn = Infinity; } },
  },
];
