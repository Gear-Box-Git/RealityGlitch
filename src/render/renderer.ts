import { CREAM, GLITCH, GLITCH_LIGHT, PLAYER } from './palette.ts';
import { Pix } from './pix.ts';
import { drawCharacter, poseOf } from './characters.ts';
import { sceneFor, type Scene } from './scene.ts';
import { withCrash } from './scenes/crash.ts';
import { WORLD_H, WORLD_W, type SimEvent } from '../sim/types.ts';
import type { World } from '../sim/world.ts';
import { CHARS } from '../sim/chars.ts';

export interface VisualOptions { reduceFlashing: boolean; }

/** Per-player animation memory that the sim has no need to know about. */
interface Anim { stride: number; spin: number; }

/**
 * Draws a World into a full-stage 640x316 buffer. The presenter then shows the camera's part of it.
 * Order: glitched world, colour grade, then the calm world again inside each Pin.
 */
export class Renderer {
  readonly pix = new Pix(WORLD_W, WORLD_H);
  private anims: Anim[] = [];
  private scene: Scene;
  private t = 0;
  constructor(readonly world: World, public opts: VisualOptions) {
    this.scene = withCrash(sceneFor(world.level), world, () => this.opts.reduceFlashing);
    this.anims = world.players.map(() => ({ stride: 0, spin: 0 }));
  }
  /** Advance animation by one frame. Call once per rendered frame with the sim events since the last. */
  update(dt: number, _events: SimEvent[]): void {
    this.t += dt;
    this.world.players.forEach((p, i) => {
      const a = this.anims[i];
      a.stride += (Math.abs(p.vx) * dt) / (11 * p.scale);
      const to = p.gdir < 0 ? Math.PI : 0;
      a.spin += (to - a.spin) * (1 - Math.exp(-dt * 9));
    });
  }
  draw(): Pix {
    const p = this.pix, w = this.world;
    p.noClip();
    this.pass(false);
    this.tears();
    for (const pin of w.pins) {
      if (pin.r < 2) continue;
      p.clipDisc(pin.x, pin.y, pin.r);
      this.pass(true);
      p.limb(pin.x, pin.y + 12, pin.x, pin.y - 6, 2, 2, CREAM);
      p.glow(pin.x, pin.y - 8, 14, 0xff6a4a, 0.12); p.disc(pin.x, pin.y - 8, 4, 0xff6a4a);
      p.noClip();
      p.ring(pin.x, pin.y, pin.r + 2, 2, GLITCH); p.ring(pin.x, pin.y, pin.r, 2, 0xffffff);
    }
    return p;
  }
  private pass(calm: boolean): void {
    const p = this.pix, w = this.world, t = this.t, sc = this.scene;
    sc.backdrop(p, w, t, calm);
    const swap = !calm && w.isActive('swap');
    for (const s of w.solids) {
      if (s.gone) continue;
      sc.solid(p, s, swap && s.mat === 'stone' ? 'liquid' : swap && s.mat === 'water' ? 'solid' : s.kind, w, t);
    }
    const sv = w.save;
    p.glow(sv.x, sv.y - 24, 46, 0x8ff5ee, 0.1); p.poly([[sv.x - 18, sv.y], [sv.x - 14, sv.y - 36], [sv.x + 14, sv.y - 36], [sv.x + 18, sv.y]], 0x12262e);
    p.rect(sv.x - 12, sv.y - 32, 24, 18, sv.flash > 0 ? 0xffffff : 0x9ff8f4); p.rect(sv.x - 6, sv.y - 32, 12, 6, 0x12262e); p.rect(sv.x - 5, sv.y - 10, 10, 3, 0xe07038);
    for (const c of w.crates) p.rect(c.x - c.w / 2, c.y - c.h / 2, c.w, c.h, 0xc8643a);
    if (!calm) for (const e of w.echoes) for (let y = 0; y < e.h; y += 3) p.rect(e.x - e.w / 2 + Math.sin(y + e.t) * 2, e.y - e.h / 2 + y, e.w, 2, GLITCH, 0.8);
    for (const c of w.cores) this.core(c.x, c.y + (c.loose ? 0 : Math.sin(t * 2.4 + c.id) * 2), c.id);
    w.players.forEach((q, i) => {
      if (q.dead > 0 || (q.invuln > 0 && q.stun <= 0 && Math.floor(t * 12) % 2)) return;
      drawCharacter(p, poseOf(q, this.anims[i].stride, this.anims[i].spin, t, CHARS[q.char].actTime), q.x, q.y, sc.rim);
      for (let n = 0; n < q.carrying; n++) this.core(q.x + q.facing * 6 * q.scale, q.y - q.gdir * (q.h / 2 + 12 + n * 9), n);
      const my = q.y - q.gdir * (q.h / 2 + 14 + q.carrying * 10);
      p.poly([[q.x - 3, my - 4 * q.gdir], [q.x + 3, my - 4 * q.gdir], [q.x, my]], PLAYER[q.char]);
    });
  }
  private core(x: number, y: number, id: number): void {
    const p = this.pix, s = Math.abs(Math.cos(this.t * 2.2 + id)) * 4 + 2.5;
    p.glow(x, y, 17, 0xffd76a, 0.12);
    p.poly([[x, y - 8], [x + s, y], [x, y + 8], [x - s, y]], 0xf2b43a); p.poly([[x, y - 8], [x + s, y], [x, y + 8]], 0xfff3b0);
  }
  private tears(): void {
    const w = this.world, p = this.pix;
    if (!w.active.length && !w.warning) return;
    const n = this.opts.reduceFlashing ? 0 : 3 + w.active.length * 2, k = Math.floor(this.t * 10);
    for (let i = 0; i < n; i++) {
      const h = Math.abs(Math.sin(k * 12.98 + i * 78.2)) * 43758.5, r = h - Math.floor(h);
      if (r < 0.5) p.rect(r * 1200, (h * 7) % WORLD_H, 30 + r * 60, 1 + (i % 2), i % 3 ? GLITCH : GLITCH_LIGHT);
    }
  }
}
