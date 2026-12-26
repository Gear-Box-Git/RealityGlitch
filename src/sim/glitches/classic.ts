import type { GlitchDef } from './def.ts';

/** The four from the concept artifact. */
export const CLASSIC: GlitchDef[] = [
  { id: 'gravity', caption: 'GRAVITY REVERSED', hint: 'THE CEILING IS THE FLOOR' },
  {
    id: 'scale', caption: 'SCALE ERROR', hint: 'SOME GROW, SOME SHRINK. MIND THE PIGEON',
    start(w) {
      // Always one giant and one tiny rival, however few are playing.
      const sizes = w.rng.shuffle([2.2, 0.5, 1.5, 0.7].slice(0, w.players.length));
      w.players.forEach((p, i) => { p.scaleTo = sizes[i % sizes.length]; });
    },
    end(w) { for (const p of w.players) p.scaleTo = 1; },
  },
  { id: 'swap', caption: 'SOLID / LIQUID SWAPPED', hint: 'STONE IS WATER, WATER IS STONE' },
  { id: 'echo', caption: 'ECHOES SOLID', hint: 'EVERY JUMP LEAVES A STEP', end(w) { w.echoes.length = 0; } },
];
