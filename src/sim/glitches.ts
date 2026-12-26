import type { World } from './world.ts';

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

export const GLITCHES: GlitchDef[] = [
  { id: 'gravity', caption: 'GRAVITY REVERSED', hint: 'THE CEILING IS THE FLOOR' },
  {
    id: 'scale', caption: 'SCALE ERROR', hint: 'SOME GROW, SOME SHRINK',
    start(w) {
      const sizes = w.rng.shuffle([1.9, 0.5, 1.35, 0.7]);
      w.players.forEach((p, i) => { p.scaleTo = sizes[i % 4]; });
    },
    end(w) { for (const p of w.players) p.scaleTo = 1; },
  },
  { id: 'swap', caption: 'SOLID / LIQUID SWAPPED', hint: 'STONE IS WATER, WATER IS STONE' },
  { id: 'echo', caption: 'ECHOES SOLID', hint: 'EVERY JUMP LEAVES A STEP', end(w) { w.echoes.length = 0; } },
];
export const glitchById = (id: string): GlitchDef => {
  const g = GLITCHES.find((d) => d.id === id);
  if (!g) throw new Error(`unknown glitch ${id}`);
  return g;
};
