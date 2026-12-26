import type { CharId, Player } from '../sim/types.ts';
import { Pix, type Color, type Pt } from './pix.ts';

/** Everything the figure needs to pose itself. Built from a Player, or by hand for menus. */
export interface Pose {
  char: CharId;
  facing: 1 | -1;
  /** Vertical flip for reversed gravity, as a body rotation in radians. */
  spin: number;
  scale: number;
  vx: number; vy: number;
  grounded: boolean;
  wet: boolean;
  wall: -1 | 0 | 1;
  /** Stride phase in radians, advanced by distance covered. */
  stride: number;
  carrying: number;
  /** 0..1 through the special move, or -1. */
  act: number;
  actX: number; actY: number;
  stun: number;
  t: number;
}
export function poseOf(p: Player, stride: number, spin: number, t: number, actTime: number): Pose {
  return {
    char: p.char, facing: p.facing, spin, scale: p.scale, vx: p.vx * p.facing, vy: p.vy * p.gdir, grounded: p.grounded, wet: p.wet, wall: p.wall,
    stride, carrying: p.carrying, act: p.actT > 0 ? 1 - p.actT / actTime : -1, actX: p.actX * p.facing, actY: p.actY * p.gdir, stun: p.stun, t,
  };
}

const spr = new Pix(224, 224);

/** Draw a figure with its body centre at x,y (body is 44px tall at scale 1). First rough rig. */
export function drawCharacter(dst: Pix, q: Pose, x: number, y: number, rim: Color, alpha = 1): void {
  spr.erase();
  const k = q.scale, cs = Math.cos(q.spin), sn = Math.sin(q.spin);
  // Local space: x forward, y up from the feet.
  const at = (lx: number, ly: number): Pt => {
    const px = lx * k * q.facing, py = (22 - ly) * k;
    return [112 + px * cs - py * sn, 112 + px * sn + py * cs];
  };
  const limb = (a: [number, number], b: [number, number], wa: number, wb: number, c: Color) => {
    const [ax, ay] = at(...a), [bx, by] = at(...b);
    spr.limb(ax, ay, bx, by, wa * k, wb * k, c);
  };
  const shape = (pts: [number, number][], c: Color) => spr.poly(pts.map((p) => at(...p)), c);
  const C = { vex: [0x1a1c2c, 0x2b3350, 0x3c4a6c], brick: [0x2e2c2a, 0xa04a1e, 0xda7a2c], zip: [0x3b2a68, 0xb97f1e, 0xeabb3a], null: [0x2e2258, 0x2e2258, 0x48388a] }[q.char];
  const run = q.grounded ? Math.min(1, Math.abs(q.vx) / 120) : 0.7, s = q.grounded ? q.stride : 0.9;
  const hip: [number, number] = [0, 22], neck: [number, number] = [4 * run, 38];
  if (q.char !== 'null') {
    for (const [ph, c] of [[Math.PI, C[0]], [0, C[0] + 0x080808]] as const) {
      const th = Math.sin(s + ph) * 0.9 * run, kn = Math.max(0, Math.cos(s + ph)) * 1.3 * run;
      const kx = Math.sin(th) * 11, ky = 22 - Math.cos(th) * 11;
      const f: [number, number] = [kx + Math.sin(th - kn) * 11, ky - Math.cos(th - kn) * 11];
      limb(hip, [kx, ky], 6, 5, c); limb([kx, ky], f, 5, 3.5, c); limb(f, [f[0] + 4, f[1]], 3, 2, q.char === 'zip' ? 0xe8e2d0 : 0x14141c);
    }
  } else shape([[4, 38], [-3, 38], [-14, 4 + Math.sin(q.t * 5) * 2], [-6, 9], [-3, 2], [1, 9], [6, 4]], C[2]);
  limb(hip, neck, 9, 11, C[1]); limb([2, 23], [neck[0] + 2, 38], 5, 6, C[2]);
  const arm: [number, number] = q.carrying ? [6, 54] : [8 + Math.sin(s + Math.PI) * 8 * run, 27];
  limb([neck[0], 36], arm, 4, 3, q.char === 'brick' ? 0x8a93a0 : C[2]);
  const hx = neck[0] + 2;
  if (q.char === 'vex') { shape([[hx - 5, 39], [hx - 5, 46], [hx, 49], [hx + 5, 46], [hx + 5, 39]], 0x35507a); shape([[hx + 1, 44], [hx + 6, 44], [hx + 6, 42], [hx + 1, 42]], 0x6ff0f0); limb([hx, 38], [hx - 20, 36 + Math.sin(q.t * 9) * 3], 4, 2, 0xe0402f); }
  if (q.char === 'brick') { shape([[hx - 4, 38], [hx - 4, 45], [hx + 4, 45], [hx + 4, 38]], 0x9a6240); shape([[hx - 5, 44], [hx - 4, 48], [hx + 4, 48], [hx + 6, 44]], 0x4a4e52); }
  if (q.char === 'zip') { shape([[hx - 3, 39], [hx - 3, 47], [hx + 4, 47], [hx + 4, 39]], 0xe0a07a); shape([[hx - 6, 45], [hx - 5, 52], [hx, 49], [hx + 2, 54], [hx + 5, 46]], 0x3fcf70); shape([[-15, 1], [15, 1], [18, 4], [-18, 4]], 0x3fdff0); }
  if (q.char === 'null') { shape([[hx - 6, 39], [hx - 6, 50], [hx + 6, 50], [hx + 6, 39]], 0x7a6440); shape([[hx - 1, 41], [hx - 1, 48], [hx + 5, 48], [hx + 5, 41]], 0x5fc7b4); }
  spr.rim(rim, 1, 0);
  dst.blit(spr, x - 112, y - 112, alpha);
}
