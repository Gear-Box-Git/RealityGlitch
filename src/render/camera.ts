import { WORLD_H, WORLD_W } from '../sim/types.ts';
import type { World } from '../sim/world.ts';

/** Framing: pulls in when the rivals bunch up, and back out to the full stage when they spread. */
export class Camera {
  x = WORLD_W / 2; y = WORLD_H / 2; w = WORLD_W;
  private want = WORLD_W;
  shake = 0;
  constructor(public zoom = true) {}
  update(world: World, dt: number): void {
    let x0 = world.save.x - 40, x1 = world.save.x + 40, y0 = world.save.y - 80, y1 = world.save.y;
    for (const p of world.players) if (p.dead <= 0) { x0 = Math.min(x0, p.x - 70); x1 = Math.max(x1, p.x + 70); y0 = Math.min(y0, p.y - 70); y1 = Math.max(y1, p.y + 50); }
    const need = Math.max(x1 - x0, (y1 - y0) * (WORLD_W / WORLD_H));
    // Settle on sizes that scale to 1080p in whole pixels; only pull in with room to spare.
    if (!this.zoom || need > 470) this.want = 640; else if (need < 440 || this.want < 640) this.want = 480;
    const k = 1 - Math.exp(-dt * 1.8), kp = 1 - Math.exp(-dt * 2.6);
    this.w += (this.want - this.w) * k;
    if (Math.abs(this.w - this.want) < 0.6) this.w = this.want;
    this.x += ((x0 + x1) / 2 - this.x) * kp; this.y += ((y0 + y1) / 2 - this.y) * kp;
    this.shake = Math.max(0, this.shake - dt * 12);
    const h = this.h;
    this.x = Math.max(this.w / 2, Math.min(WORLD_W - this.w / 2, this.x));
    this.y = Math.max(h / 2, Math.min(WORLD_H - h / 2, this.y));
  }
  get h(): number { return (this.w * WORLD_H) / WORLD_W; }
  /** View rectangle in world pixels, with shake. */
  view(t: number, calm: boolean): { x: number; y: number; w: number; h: number } {
    const s = calm ? 0 : this.shake;
    return { x: this.x - this.w / 2 + Math.sin(t * 91) * s, y: this.y - this.h / 2 + Math.cos(t * 77) * s, w: this.w, h: this.h };
  }
}
