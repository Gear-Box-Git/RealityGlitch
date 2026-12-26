import type { World } from '../world.ts';

/**
 * A glitch is a rule change. Continuous effects are read by the physics through
 * `world.glitchAt(id, x, y)`, which is false inside a Pin bubble, so every rule
 * must go through that call. One-off work belongs in start/step/end.
 */
export interface GlitchDef {
  id: string;
  /** Lower-bar caption, as in the artifact. */
  caption: string;
  /** One line that tells players what to do about it. */
  hint: string;
  start?(w: World): void;
  step?(w: World, dt: number): void;
  end?(w: World): void;
}
