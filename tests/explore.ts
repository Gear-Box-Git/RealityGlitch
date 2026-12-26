import { CHAR_IDS, TICK, noInput, type CharId, type Vec } from '../src/sim/types.ts';
import { CHARS } from '../src/sim/chars.ts';
import { stepPlayer } from '../src/sim/player.ts';
import { glitchById } from '../src/sim/glitches.ts';
import { World } from '../src/sim/world.ts';

const TRIES = [-1, 0, 1].flatMap((x) => [{ x, jump: 60, drop: 0 }, { x, jump: 14, drop: 0 }, { x, jump: 6, drop: 0 }, { x, jump: 0, drop: 8 }, { x, jump: 0, drop: 0 }])
  // Climb straight up, then lean.
  .concat([-1, 1].flatMap((x) => [{ x: x * 10, jump: 60, drop: 0 }, { x: x * 10, jump: 0, drop: 8 }]));

export interface Found { grounds: Set<number>; save: boolean; cores: Set<number>; }
/**
 * Everything one rival can get to from where they stand, found by actually moving them with the real physics.
 * Stops early once the Save Point and `enough` cores are found. The world itself is not stepped, so moving islands are judged where they are now.
 */
export function explore(w: World, char: CharId, from: Vec, gravity: 1 | -1, cores: Vec[], enough = Infinity): Found {
  const p = w.players[CHAR_IDS.indexOf(char)], found: Found = { grounds: new Set(), save: false, cores: new Set() };
  w.active = gravity < 0 ? [{ def: glitchById('gravity'), age: 0 }] : w.active.filter((a) => a.def.id !== 'gravity');
  const crates = w.crates; w.crates = [];
  const todo: number[] = [];
  const reset = (x: number, y: number) => Object.assign(p, { x, y, vx: 0, vy: 0, w: 14, h: 44, scale: 1, gdir: gravity, grounded: false, stun: 0, dead: 0, wall: 0, coyote: 0, jumpBuf: 0, jumpHeld: false, airJumps: 0, actT: 0, carrying: CHARS[char].carry, bankT: 0, prev: noInput() });
  const look = () => {
    if (Math.abs(p.x - w.save.x) < 20 && p.y + p.h / 2 > w.save.y - 42 && p.y - p.h / 2 < w.save.y + 4) found.save = true;
    cores.forEach((c, i) => { if (Math.abs(p.x - c.x) < 16 && Math.abs(p.y - c.y) < 31) found.cores.add(i); });
  };
  const run = (dir: number, jump: number, drop: number, ticks: number) => {
    let air = false;
    for (let n = 0; n < ticks; n++) {
      const x = Math.abs(dir) > 1 ? (n > 14 ? Math.sign(dir) : 0) : dir;
      stepPlayer(w, p, { ...noInput(), x, jump: n > 0 && n < jump, y: n < drop ? gravity : 0 }, TICK);
      w.events.length = 0;
      if (p.dead > 0) return;
      look();
      if (p.grounded && !found.grounds.has(p.groundId)) { found.grounds.add(p.groundId); todo.push(p.groundId); }
      if (!p.grounded) air = true; else if (air && n > 12) return;
    }
  };
  reset(from.x, from.y - 22); run(0, 0, 0, 90);
  while (todo.length && !(found.save && found.cores.size >= enough)) {
    const id = todo.pop()!, s = id === 0 ? { x: 0, w: 640, y: -8, h: 8 } : w.solids.find((q) => q.id === id)!;
    const x0 = Math.max(8, s.x + 3), x1 = Math.min(632, s.x + s.w - 3), n = Math.max(2, Math.ceil((x1 - x0) / 28));
    for (let i = 0; i <= n; i++) for (const t of TRIES) {
      reset(x0 + ((x1 - x0) * i) / n, gravity > 0 ? s.y - 22 : s.y + s.h + 22);
      run(t.x, t.jump, t.drop, 110);
    }
  }
  w.crates = crates;
  return found;
}
