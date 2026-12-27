import { WORLD_H, WORLD_W } from '../sim/types.ts';
import type { World } from '../sim/world.ts';

const ASPECT = WORLD_W / WORLD_H, CLOSE = 480;
/** Critically damped follow: no overshoot, no snap. */
class Spring {
  v = 0;
  constructor(public x: number) {}
  to(target: number, time: number, dt: number): void {
    const o = 2 / time, k = o * dt, e = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k), d = this.x - target, t = (this.v + o * d) * dt;
    this.v = (this.v - o * t) * e;
    this.x = target + (d + t) * e;
  }
}
const clamp = (v: number, a: number, b: number) => (a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v)));

/**
 * Framing. Rests at two sizes that scale to 1080p in whole pixels (640 and 480 wide), pulls in only
 * after everyone has been comfortably close for a while, and never lets a living player leave the picture.
 */
export class Camera {
  shake = 0;
  private sx = new Spring(WORLD_W / 2);
  private sy = new Spring(WORLD_H / 2);
  private sw = new Spring(WORLD_W);
  private close = false;
  private calmFor = 0;
  private stuns: number[] = [];
  private flash = 0;
  private crashed = false;
  constructor(public zoom = true) {}
  get x(): number { return this.sx.x; }
  get y(): number { return this.sy.x; }
  get w(): number { return this.sw.x; }
  get h(): number { return this.w / ASPECT; }

  update(world: World, dt: number): void {
    this.feel(world, dt);
    const alive = world.players.filter((p) => p.dead <= 0);
    const box = (m: number, save: boolean) => {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      const add = (a: number, b: number, c: number, d: number) => { x0 = Math.min(x0, a); x1 = Math.max(x1, b); y0 = Math.min(y0, c); y1 = Math.max(y1, d); };
      for (const p of alive) add(p.x - p.w / 2 - m, p.x + p.w / 2 + m, p.y - p.h / 2 - m, p.y + p.h / 2 + m * 0.6);
      if (save || !alive.length) add(world.save.x - 34, world.save.x + 34, world.save.y - 60, world.save.y + 14);
      x0 = Math.max(0, x0); x1 = Math.min(WORLD_W, x1); y0 = Math.max(0, y0); y1 = Math.min(WORLD_H, y1);
      return { x0, x1, y0, y1, need: Math.max(x1 - x0, (y1 - y0) * ASPECT) };
    };
    const loose = box(54, true), tight = box(12, false);
    let want: number, tx = (loose.x0 + loose.x1) / 2, ty = (loose.y0 + loose.y1) / 2, time = 1.1;
    if (world.countdown > 0) {
      // Opening: a slow push towards the rivals while the count runs.
      want = Math.max(CLOSE, box(30, true).need); time = 2.4;
    } else if (world.over) {
      // Ending: settle a little closer, leaning towards the winner.
      const win = world.ranking()[0]?.player;
      want = Math.max(this.close ? 460 : 600, tight.need); time = 1.8;
      if (win && win.dead <= 0) { tx = (tx + win.x) / 2; ty = (ty + win.y) / 2; }
    } else {
      this.calmFor = loose.need < 430 ? this.calmFor + dt : 0;
      if (this.close ? loose.need > 474 : this.calmFor > 1.4) { this.close = !this.close; this.calmFor = 0; }
      want = this.close ? CLOSE : WORLD_W;
      time = this.close ? 1.5 : 0.8;
    }
    if (!this.zoom) want = WORLD_W;
    this.sw.to(want, time, dt);
    if (Math.abs(this.w - want) < 0.4) { this.sw.x = want; this.sw.v = 0; }
    // A change of mind mid-pull can carry the spring a hair past the full stage.
    if (this.w > WORLD_W) { this.sw.x = WORLD_W; this.sw.v = 0; }
    this.sx.to(tx, 0.9, dt); this.sy.to(ty, 0.9, dt);
    // The hard promise: whoever is alive is inside the frame, whatever the springs would like.
    if (this.zoom && tight.need > this.w) this.sw.x = Math.min(WORLD_W, tight.need);
    const hw = this.w / 2, hh = this.h / 2;
    if (alive.length) { this.sx.x = clamp(this.x, tight.x1 - hw, tight.x0 + hw); this.sy.x = clamp(this.y, tight.y1 - hh, tight.y0 + hh); }
    this.sx.x = clamp(this.x, hw, WORLD_W - hw); this.sy.x = clamp(this.y, hh, WORLD_H - hh);
  }

  /** Knocks are read from the world itself, so nothing has to be wired. */
  private feel(w: World, dt: number): void {
    this.shake = Math.max(0, this.shake - this.shake * 7 * dt - 1.5 * dt);
    w.players.forEach((p, i) => {
      if (p.stun > (this.stuns[i] ?? 0) + 0.1) this.shake = Math.max(this.shake, w.players[p.lastHitBy]?.char === 'brick' ? 4 : 2);
      this.stuns[i] = p.stun;
    });
    if (w.save.flash > this.flash + 0.1) this.shake = Math.max(this.shake, 1.2);
    this.flash = w.save.flash;
    if (w.crashed && !this.crashed) this.shake = 8;
    this.crashed = w.crashed;
  }

  /** View rectangle in world pixels. Shake borrows its room from the frame, so it never shows past the edge. */
  view(t: number, calm: boolean): { x: number; y: number; w: number; h: number } {
    const s = calm ? 0 : this.shake, w = this.w - s * 2, h = w / ASPECT;
    const dx = Math.sin(t * 71) * s * 0.7 + Math.sin(t * 113) * s * 0.3, dy = (Math.cos(t * 83) * s * 0.7 + Math.sin(t * 127) * s * 0.3) / ASPECT;
    return { x: this.x - w / 2 + dx, y: this.y - h / 2 + dy, w, h };
  }
}
