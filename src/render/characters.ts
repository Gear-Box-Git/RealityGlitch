/** The cast. Rigs, animation and drawing live in ./characters/. */
import type { Pose } from './characters/poses.ts';

export { STATES, stateOf, strideStep, type FigureState, type Pose } from './characters/poses.ts';
export { carryPoint, drawCharacter, handPosition } from './characters/draw.ts';
export { FigureAnimator, type Actor } from './characters/animator.ts';
export { drawPigeon, type PigeonPose } from './characters/pigeon.ts';

/** A pose for menus and results: pick a state and pass the time. */
export function menuPose(char: Pose['char'], state: Pose['state'], t: number, scale = 1, facing: 1 | -1 = 1): Pose {
  return { char, facing, spin: 0, scale, vx: 0, vy: 0, grounded: true, wet: false, wall: 0, stride: t * 17, carrying: 0, act: -1, actX: 1, actY: 0, stun: 0, t, state };
}
