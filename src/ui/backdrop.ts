import { drawTitleBackdrop } from '../render/scenes/title.ts';
import type { Pix } from '../render/pix.ts';

/**
 * The rooftop at dusk behind the title and the menus, drawn over the whole 480x270 picture.
 * `tear` opens the sky from 0 (whole) to 1. The finished scene plugs in at the last line:
 * (p, t, tear) => drawTitleBackdrop(p, t, 480, 270, tear)
 */
export type Backdrop = (p: Pix, t: number, tear: number) => void;
/** Where the rivals' feet go. */
export const ROOF_Y = 219;

export const titleBackdrop: Backdrop = (p, t, tear) => drawTitleBackdrop(p, t, 480, 270, tear);
