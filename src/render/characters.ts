/** The cast. Rigs, animation and drawing live in ./characters/. */
import type { Player } from '../sim/types.ts';
import type { Pose } from './characters/poses.ts';

export { STATES, stateOf, strideStep, type FigureState, type Pose } from './characters/poses.ts';
export { carryPoint, drawCharacter, drawEcho, handPosition } from './characters/draw.ts';
export { FigureAnimator, type Actor } from './characters/animator.ts';
export { drawPigeon, type PigeonPose } from './characters/pigeon.ts';

/** A pose straight from a Player, with no memory. A FigureAnimator gives blending, cloth and follow-through. */
export function poseOf(p: Player, stride: number, spin: number, t: number, actTime: number): Pose {
  return {
    char: p.char, facing: p.facing, spin, scale: p.scale, vx: p.vx * p.facing, vy: p.vy * p.gdir, grounded: p.grounded, wet: p.wet, wall: p.wall,
    stride, carrying: p.carrying, act: p.actT > 0 ? 1 - p.actT / actTime : -1, actX: p.actX * p.facing, actY: p.actY * p.gdir, stun: p.stun, t,
  };
}
/** A pose for menus and results: pick a state and pass the time. */
export function menuPose(char: Pose['char'], state: Pose['state'], t: number, scale = 1, facing: 1 | -1 = 1): Pose {
  return { char, facing, spin: 0, scale, vx: 0, vy: 0, grounded: true, wet: false, wall: 0, stride: t * 17, carrying: 0, act: -1, actX: 1, actY: 0, stun: 0, t, state };
}
