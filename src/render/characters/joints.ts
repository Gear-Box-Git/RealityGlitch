import type { CharId } from '../../sim/types.ts';

/**
 * Figures are measured in reference pixels: 88 of them stand 44px tall at scale 1. The origin is on
 * the ground under the body, x runs forward, y runs up. Angles are radians; limb angles are zero
 * hanging straight down and grow forwards.
 */
export class Joints {
  /** Hip (for Null, the point the coat hangs from is one torso above this). */
  hx = 0; hy = 40;
  lean = 0; nod = 0;
  /** Ankles and shoe pitch (positive lifts the heel). n is the near side, f the far side. */
  nx = 0; ny = 5; na = 0;
  fx = 0; fy = 5; fa = 0;
  /** Upper arm angle (from vertical, not from the torso) and elbow bend. */
  nu = 0; ne = 0.2;
  fu = 0; fe = 0.2;
  /** Whole-body rotation on top of the gravity spin. */
  roll = 0;
  /** Zip's board: centre and tilt. */
  bx = 0; by = 8; ba = 0;
  /** Cloth: 0 hangs, 1 streams behind; rise lifts hems when falling. */
  sway = 0; rise = 0;
  /** Blade length 0..1 and its angle off the forearm. */
  blade = 0; bladeA = 0;
}
type Num = { [K in keyof Joints]: number };
const KEYS = Object.keys(new Joints()) as (keyof Num)[];
const ZERO = new Joints();
export const reset = (j: Joints): void => { for (const k of KEYS) j[k] = ZERO[k]; };
export const copy = (to: Joints, from: Joints): void => { for (const k of KEYS) to[k] = from[k]; };
/** Move `j` a fraction t of the way to `to`. */
export const ease = (j: Joints, to: Joints, t: number): void => { for (const k of KEYS) j[k] += (to[k] - j[k]) * t; };

export interface Build {
  /** Size against the 88 unit figure. */
  size: number;
  hip: number; torso: number; thigh: number; shin: number;
  /** Shoulder in torso space (forward, along the spine). */
  sx: number; sy: number;
  upper: number; fore: number; upperF: number; foreF: number;
}
export const BUILD: Record<CharId, Build> = {
  vex: { size: 1, hip: 40.5, torso: 27, thigh: 18.7, shin: 18.7, sx: -0.5, sy: 23.5, upper: 12.5, fore: 13, upperF: 12.5, foreF: 13 },
  brick: { size: 1.02, hip: 39, torso: 26, thigh: 18, shin: 18, sx: -0.5, sy: 21.5, upper: 14, fore: 27, upperF: 14, foreF: 14 },
  zip: { size: 0.94, hip: 43, torso: 24, thigh: 20.5, shin: 18, sx: 0.5, sy: 21, upper: 14.5, fore: 13.5, upperF: 14.5, foreF: 13.5 },
  null: { size: 0.9, hip: 44, torso: 30, thigh: 0, shin: 0, sx: 1, sy: 25, upper: 15.5, fore: 15, upperF: 15.5, foreF: 15 },
};
