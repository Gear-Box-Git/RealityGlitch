import type { CharId } from '../sim/types.ts';

export type BotSkill = 'easy' | 'normal' | 'hard';

/** What separates the skills: how late, how loose and how wise. Never how fast. */
export interface Skill {
  /** Ticks before anything seen or felt is acted on. */
  delay: number;
  /** Ticks between second thoughts about the plan. */
  ponder: number;
  /** Spread of take-off and landing points, px. */
  aim: number;
  /** Noise on how good a plan looks, as a fraction. */
  whim: number;
  /** Chance of daydreaming for a moment after reaching a goal. */
  dawdle: number;
  /** How long that lasts at most, in ticks. */
  pause: number;
  /** Chance of taking an opening for a special move when one shows. */
  strike: number;
  dodge: number;
  /** Chance of thinking of the Pin when it would help. */
  pin: number;
  /** Reads the race for a core, the clock and the distance home. */
  foresight: number;
}
export const SKILLS: Record<BotSkill, Skill> = {
  easy: { delay: 28, ponder: 70, aim: 8, whim: 0.55, dawdle: 1, pause: 150, strike: 0.25, dodge: 0.05, pin: 0.25, foresight: 0.3 },
  normal: { delay: 16, ponder: 36, aim: 4, whim: 0.25, dawdle: 0.85, pause: 70, strike: 0.55, dodge: 0.3, pin: 0.75, foresight: 0.8 },
  hard: { delay: 9, ponder: 20, aim: 1.2, whim: 0.05, dawdle: 0, pause: 1, strike: 0.9, dodge: 0.65, pin: 1, foresight: 1 },
};

export interface Nature {
  /** Pull towards rivals who are carrying. */
  mug: number;
  /** Extra worry per core in hand: high banks early, low hoards. */
  nerves: number;
  /** Taste for the upper tiers, and for the ground by the Save Point. */
  heights: number;
  guard: number;
  /** How much a crowd puts them off. */
  shy: number;
  /** Ticks to cool off between swings at people. */
  temper: number;
  /** Likes a breather between errands (1 is average); scales how often and how long. */
  idle: number;
}
export const NATURES: Record<CharId, Nature> = {
  // Never sits still; grabs one and sprints it home, and bumps anyone on the way.
  vex: { mug: 0.5, nerves: 0, heights: 0, guard: 0, shy: 0.5, temper: 500, idle: 1.15 },
  // Fills both arms, then plants himself by the Save Point and swings.
  brick: { mug: 0.5, nerves: 0.02, heights: -0.15, guard: 0.1, shy: 0.35, temper: 140, idle: 0.9 },
  // Lives on the top tiers and drops in from above.
  zip: { mug: 1.1, nerves: 0.3, heights: 0.2, guard: 0, shy: 0.55, temper: 60, idle: 0.35 },
  // Would sooner take yours than find one.
  null: { mug: 0.5, nerves: 0.06, heights: 0, guard: 0.15, shy: 0.6, temper: 1000, idle: 1 },
};
