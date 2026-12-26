import type { CharId } from '../sim/types.ts';
import type { Color } from './pix.ts';

/** Magenta is reserved for glitches. Nothing else in the game may use it. */
export const GLITCH: Color = 0xf23bb4;
export const GLITCH_LIGHT: Color = 0xff7ad6;
export const INK: Color = 0x000000;
export const CREAM: Color = 0xfff0cc;
export const TEXT_DIM: Color = 0xa9bdae;

/** Player colours, sampled from the score pips in the artifact. */
export const PLAYER: Record<CharId, Color> = { vex: 0xe04434, brick: 0xe28332, zip: 0x4cd07a, null: 0x8a78e0 };
