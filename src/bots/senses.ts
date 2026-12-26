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
  /** Ticks of confusion left after being somewhere else all of a sudden. */
  dazed = 0;
  private log: Sight[][] = [];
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
    if (p.dead > 0) { this.air = 0; this.px = p.x; this.py = p.y; return; }
    const jumped = Math.abs(p.x - this.px) + Math.abs(p.y - this.py) > 26 && p.actT <= 0;
    if (jumped) this.dazed = this.delay;
    const free = !jumped && p.stun <= 0 && p.actT <= 0 && !p.wet;
    // Steering: did the push move me the way I pushed?
    if (free && Math.abs(sent) > 0.3 && p.wall === 0) {
      const gap = sent * CHARS[p.char].run * 0.7 - this.pvx, a = p.vx - this.pvx;
      if (Math.abs(gap) > 25 && gap * sent > 0) {
        const want = CHARS[p.char].accel * TICK;
        if (Math.abs(a) > want * 0.04) this.odd += Math.sign(a) === Math.sign(gap) ? -1 : 1;
        this.odd = Math.max(0, this.odd);
        if (this.odd > this.delay) { this.mirror = this.mirror > 0 ? -1 : 1; this.odd = 0; this.dazed = 3; }
        if (p.grounded && a * gap > 0 && this.air === 0) this.grip += (Math.min(1, Math.abs(a) / want) - this.grip) * 0.06;
      }
    }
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

  see(w: World, id: number): Sight {
    const d = Math.min(this.delay, DEPTH - 1, Math.max(0, w.tick - 1));
    const s = (this.log[(w.tick - d + DEPTH) % DEPTH] ?? this.log[w.tick % DEPTH])[id];
    const t = Math.min(d, 14) * TICK;
    return { ...s, x: Math.max(7, Math.min(WORLD_W - 7, s.x + s.vx * t)), y: s.y + (s.grounded ? 0 : s.vy * t * 0.6) };
  }
}
