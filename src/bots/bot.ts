import { noInput, type Input, type Player } from '../sim/types.ts';
import type { World } from '../sim/world.ts';
import { CHARS } from '../sim/chars.ts';

export type BotSkill = 'easy' | 'normal' | 'hard';

/** Placeholder bot: heads for the nearest core or the Save Point and hops when the target is above. */
export class Bot {
  private hop = 0;
  constructor(readonly id: number, readonly skill: BotSkill = 'normal') {}
  think(w: World): Input {
    const p: Player = w.players[this.id], i = noInput();
    if (p.dead > 0) return i;
    const full = p.carrying >= CHARS[p.char].carry || (p.carrying > 0 && !w.cores.length);
    const t = full ? { x: w.save.x, y: w.save.y - 20 } : [...w.cores].sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    if (!t) return i;
    const dx = t.x - p.x, dy = (t.y - p.y) * p.gdir;
    if (Math.abs(dx) > 6) i.x = Math.sign(dx);
    this.hop--;
    if (dy < -24 && this.hop < -8 && p.grounded) this.hop = 24;
    if (p.wall) this.hop = 20;
    i.jump = this.hop > 0;
    if (dy > 40 && p.grounded) i.y = p.gdir;
    i.act = w.players.some((q) => q !== p && q.carrying > 0 && Math.abs(q.x - p.x) < 40 && Math.abs(q.y - p.y) < 30) && w.tick % 20 < 2;
    i.pin = w.active.length > 0 && p.carrying > 0 && Math.abs(dx) < 50 && Math.abs(dy) > 60;
    return i;
  }
}
