/** The full pool of glitches. The rules themselves live in ./glitches/ and are read through ./rules.ts. */
import { CLASSIC } from './glitches/classic.ts';
import { MOTION } from './glitches/motion.ts';
import { PEOPLE } from './glitches/people.ts';
import { PLACE } from './glitches/place.ts';
import type { GlitchDef } from './glitches/def.ts';

export type { GlitchDef } from './glitches/def.ts';

export const GLITCHES: GlitchDef[] = [...CLASSIC, ...MOTION, ...PEOPLE, ...PLACE];
export const glitchById = (id: string): GlitchDef => {
  const g = GLITCHES.find((d) => d.id === id);
  if (!g) throw new Error(`unknown glitch ${id}`);
  return g;
};
