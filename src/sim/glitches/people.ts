import { type Player } from '../types.ts';
import type { World } from '../world.ts';
import { unstick } from '../physics.ts';
import type { GlitchDef } from './def.ts';

const SWAP_EVERY = 6, REWIND_EVERY = 5, REWIND_BACK = 2;

const feetOf = (p: Player) => p.y + (p.gdir * p.h) / 2;
/** Put a player somewhere new, standing on the same spot whatever their size. */
function place(w: World, p: Player, x: number, feet: number, vx: number, vy: number): void {
  p.x = x; p.y = feet - (p.gdir * p.h) / 2; p.vx = vx; p.vy = vy;
  p.actT = 0; p.grounded = false; p.groundId = -1; p.coyote = 0; p.wall = 0; p.bankT = 0; p.jumpHeld = false;
  unstick(w, p, p.gdir);
}

/** Everyone in play takes the place of the next one round. */
function planSwap(w: World): void {
  const on = w.players.filter((p) => p.dead <= 0 && w.glitchAt('bodies', p.x, p.y));
  w.bodySwapTo = w.players.map((p) => (on.length > 1 && on.includes(p) ? on[(on.indexOf(p) + 1) % on.length].id : -1));
}
function swapBodies(w: World): void {
  const at = w.players.map((p) => ({ x: p.x, feet: feetOf(p), vx: p.vx, vy: p.vy }));
  for (const p of w.players) {
    const to = at[w.bodySwapTo[p.id]];
    if (!to) continue;
    w.fx('swapbody', p.x, p.y, p.id);
    place(w, p, to.x, to.feet, to.vx, to.vy);
  }
}
function rewind(w: World): void {
  for (const p of w.players) {
    const to = w.rewindTo[p.id];
    if (!to || p.dead > 0 || !w.glitchAt('rewind', p.x, p.y)) continue;
    w.fx('rewind', p.x, p.y, p.id);
    place(w, p, to.x, to.y + (p.gdir * p.h) / 2, 0, 0);
  }
  w.rewindTo = [];
}

/** Glitches between the rivals. */
export const PEOPLE: GlitchDef[] = [
  {
    id: 'bodies', caption: 'BODIES SWAPPED', hint: 'SOON YOU STAND WHERE THEY STOOD',
    start(w) { w.bodySwapIn = SWAP_EVERY; planSwap(w); },
    step(w, dt) {
      w.bodySwapIn -= dt;
      planSwap(w);
      if (w.bodySwapIn <= 0) { w.bodySwapIn += SWAP_EVERY; swapBodies(w); }
    },
    end(w) { w.bodySwapIn = Infinity; w.bodySwapTo = []; },
  },
  {
    id: 'rewind', caption: 'REWIND LOOP', hint: 'YOU SNAP BACK. CORES AND SCORES DO NOT',
    start(w) { w.rewindIn = REWIND_EVERY; w.rewindTo = []; },
    step(w, dt) {
      const before = w.rewindIn;
      w.rewindIn -= dt;
      if (before > REWIND_BACK && w.rewindIn <= REWIND_BACK) w.rewindTo = w.players.map((p) => (p.dead > 0 ? null : { x: p.x, y: p.y }));
      for (const p of w.players) if (p.dead > 0) w.rewindTo[p.id] = null;
      if (w.rewindIn <= 0) { w.rewindIn += REWIND_EVERY; rewind(w); }
    },
    end(w) { w.rewindIn = Infinity; w.rewindTo = []; },
  },
  {
    id: 'copy', caption: 'COPY ERROR', hint: 'YOUR MIRROR DOUBLE GRABS CORES TOO',
    start(w) { w.doubles = w.players.map((p) => ({ owner: p.id, x: 640 - p.x, y: p.y, facing: -p.facing as 1 | -1, off: 0 })); },
    end(w) { w.doubles = []; },
  },
  { id: 'tag', caption: 'OWNERSHIP LOST', hint: 'TOUCH A RIVAL TO TAKE A CORE', end(w) { for (const p of w.players) p.tagCd = 0; } },
  { id: 'stomp', caption: 'HEADS SPRUNG', hint: 'LAND ON A RIVAL TO KNOCK A CORE LOOSE' },
  { id: 'impact', caption: 'IMPACT ERROR', hint: 'EVERY LANDING THROWS THE OTHERS' },
];
