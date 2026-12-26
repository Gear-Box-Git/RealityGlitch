import { CHARS, GRAVITY } from '../sim/chars.ts';
import { TICK, WORLD_W, type Player } from '../sim/types.ts';
import type { World } from '../sim/world.ts';

/** A rival as last noticed, moved on by guesswork. */
export interface Sight {
  id: number; x: number; y: number; vx: number; vy: number;
  carrying: number; safe: boolean; down: boolean; act: boolean; facing: number; grounded: boolean;
}
const DEPTH = 32;

/**
 * What a bot knows. Rivals are seen a reaction time late. The rules of the moment are felt through
 * the bot's own body: does the stick go the wrong way, how hard does it fall, how well does it grip.
 */
export class Senses {
  /** 1, or -1 once pushing right has been noticed to go left. */
  mirror: 1 | -1 = 1;
  /** Fraction of normal gravity, and of normal grip. */
  gravity = 1;
  grip = 1;
  /** The stage's sides have been seen to join up. */
  wrap = false;
  private wrapIds: string[] | null = null;
  /** Take-off speeds as measured, by size and by whether it was from the frame's ceiling. */
  private leaps = new Map<string, number>();
  private fromTop = false; private wasUp = false;
  /** Ticks of confusion left after being somewhere else all of a sudden. */
  dazed = 0;
  private log: Sight[][] = [];
  /** The floor bounces. */
  springy = false;
  private bounces = 0; private calm = 0;
  private odd = 0;
  private gs = 0; private gn = 0; private gl = 0;
  private px = 0; private py = 0; private pvx = 0; private pvy = 0; private air = 0; private pg = 1;

  constructor(private delay: number) {}

  /** `sent` is the stick as the body received it last tick. */
  update(w: World, p: Player, sent: number): void {
    const slot = this.log[w.tick % DEPTH] ??= w.players.map((q) => ({ id: q.id, x: 0, y: 0, vx: 0, vy: 0, carrying: 0, safe: false, down: true, act: false, facing: 1, grounded: false }));
    for (const q of w.players) {
      const s = slot[q.id];
      s.x = q.x; s.y = q.y; s.vx = q.vx; s.vy = q.vy; s.carrying = q.carrying; s.safe = q.invuln > 0; s.down = q.dead > 0;
      s.act = q.actT > 0; s.facing = q.facing; s.grounded = q.grounded;
    }
    this.dazed = Math.max(0, this.dazed - 1);
    this.watchEdges(w);
    if (p.dead > 0) { this.air = 0; this.px = p.x; this.py = p.y; return; }
    const jumped = Math.abs(p.x - this.px) + Math.abs(p.y - this.py) > 26 && p.actT <= 0;
    if (jumped && !(this.wrap && Math.abs(p.x - this.px) > 500)) this.dazed = this.delay;
    const free = !jumped && p.stun <= 0 && p.actT <= 0 && !p.wet;
    // Landed, and thrown straight back up without asking.
    if (free && this.pvy * this.pg > 90 && p.gdir === this.pg && p.vy * p.gdir < -60 && !p.input.jump) { this.calm = 0; if (++this.bounces > 1) this.springy = true; }
    else if (p.grounded && ++this.calm > 240) { this.bounces = 0; this.springy = false; }
    // Spring: how fast did that jump leave the ground?
    if (p.grounded) { this.fromTop = p.groundId === 0 && p.gdir < 0; this.wasUp = false; }
    else if (!this.wasUp && !p.wet && p.input.jump && p.vy * p.gdir < -150 && p.actT <= 0 && p.stun <= 0) {
      this.wasUp = true;
      const v = -p.vy * p.gdir + GRAVITY * this.gravity * TICK, usual = CHARS[p.char].jump * p.scale ** 0.25;
      // Only a real difference is worth redrawing the map for; less than usual was a jump cut short.
      if (this.air === 0 && !jumped && v > usual * 0.93) this.leaps.set(this.leapKey(p.scale, this.fromTop), v > usual * 1.05 ? Math.round(v / 12) * 12 : 0);
    }
    // Steering: did the push move me the way I pushed?
    if (free && Math.abs(sent) > 0.3 && p.wall === 0) {
      const gap = sent * CHARS[p.char].run * 0.7 - this.pvx, a = p.vx - this.pvx;
      if (Math.abs(gap) > 25 && gap * sent > 0) {
        const want = CHARS[p.char].accel * TICK;
        if (a * gap > 0 && Math.abs(a) > want * 0.04) this.odd = Math.max(0, this.odd - 1);
        else if (a * gap < 0 && Math.abs(a) > want * 0.25) this.odd++;
        if (p.grounded && a * gap > 0 && this.air === 0) this.grip += (Math.min(1, Math.abs(a) / want) - this.grip) * 0.06;
      }
    }
    // Pushing off from a wall and staying glued to it says the same.
    else if (free && Math.abs(sent) > 0.3 && p.wall === -Math.sign(sent) && Math.abs(p.vx) < 5) this.odd++;
    if (this.odd > this.delay) { this.mirror = this.mirror > 0 ? -1 : 1; this.odd = 0; this.dazed = 3; }
    // Weight: how fast does speed build in free flight? Slow time shows as distance lagging speed.
    if (free && !p.grounded && this.pg === p.gdir && !(p.char === 'null' && p.input.jump && p.vy * p.gdir > 0)) {
      this.air++;
      const g = ((p.vy - this.pvy) * p.gdir) / TICK, pace = Math.abs(p.vy) > 40 ? (p.y - this.py) / (p.vy * TICK) : 0;
      if (this.air > 2 && g > 60 && g < 2200 && pace > 0.2 && pace < 1.6) {
        const v = g / pace / GRAVITY / (p.vy * p.gdir > 0 ? 1.12 : 1);
        if (Math.abs(v - this.gl) < 0.06) { this.gs += v; this.gn++; } else { this.gs = v; this.gn = 1; }
        this.gl = v;
        if (this.gn >= Math.max(6, this.delay * 0.7)) { this.gravity = Math.round((this.gs / this.gn) * 10) / 10; this.gn = 0; this.gs = 0; }
      }
    } else if (p.grounded) this.air = 0;
    this.px = p.x; this.py = p.y; this.pvx = p.vx; this.pvy = p.vy; this.pg = p.gdir;
  }

  private leapKey(scale: number, top: boolean): string { return `${Math.round(scale * 10)}${top}`; }
  /** Take-off speed to expect, or 0 when it has not been felt yet. */
  leap(scale: number, top: boolean): number { return this.leaps.get(this.leapKey(scale, top)) ?? 0; }

  /** Somebody leaving at one side and turning up at the other gives it away, and shows which glitch does it. */
  private watchEdges(w: World): void {
    const before = this.log[(w.tick - 1 + DEPTH) % DEPTH], now = this.log[w.tick % DEPTH];
    if (before) for (const a of now) {
      const b = before[a.id];
      if (a.down || b.down || Math.abs(a.x - b.x) < WORLD_W - 60 || Math.abs(a.y - b.y) > 20) continue;
      const on = w.active.map((g) => g.def.id);
      this.wrapIds = this.wrapIds ? this.wrapIds.filter((q) => on.includes(q)) : on;
    }
    this.wrap = !!this.wrapIds && w.active.some((g) => this.wrapIds!.includes(g.def.id));
  }

  see(w: World, id: number): Sight {
    const d = Math.min(this.delay, DEPTH - 1, Math.max(0, w.tick - 1));
    const s = (this.log[(w.tick - d + DEPTH) % DEPTH] ?? this.log[w.tick % DEPTH])[id];
    const t = Math.min(d, 14) * TICK;
    return { ...s, x: Math.max(7, Math.min(WORLD_W - 7, s.x + s.vx * t)), y: s.y + (s.grounded ? 0 : s.vy * t * 0.6) };
  }
}
