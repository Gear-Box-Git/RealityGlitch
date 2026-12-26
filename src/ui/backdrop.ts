import type { Pix } from '../render/pix.ts';

/**
 * The rooftop at dusk behind the title and the menus, drawn over the whole 480x270 picture.
 * `tear` opens the sky from 0 (whole) to 1. The finished scene plugs in at the last line:
 * (p, t, tear) => drawTitleBackdrop(p, t, 480, 270, tear)
 */
export type Backdrop = (p: Pix, t: number, tear: number) => void;
/** Where the rivals' feet go. */
export const ROOF_Y = 219;

const standIn: Backdrop = (p) => {
  for (const [y, c] of [[0, 0x1c2046], [28, 0x2c2454], [58, 0x542c60], [84, 0x8c3c60], [112, 0xc85850], [142, 0xf08848], [168, 0xffb850]] as const) p.rect(0, y, 480, 270 - y, c);
  p.disc(340, 168, 45, 0xffecb0);
  for (let i = 0; i < 30; i++) { const h = 30 + ((i * 37) % 53); p.rect(i * 17 - 6, 238 - h, 18, h, i % 3 ? 0x6e3460 : 0x8a4064); }
  for (let i = 0; i < 24; i++) { const h = 14 + ((i * 29) % 31); p.rect(i * 21 - 9, 238 - h, 22, h, 0x4a2450); if (i % 4 === 1) p.rect(i * 21, 230 - h / 2, 2, 2, 0xffc860); }
  p.rect(0, 226, 480, 44, 0x120e20); p.rect(90, ROOF_Y, 304, 51, 0x120e20); p.rect(90, ROOF_Y, 304, 2, 0xf09048);
  p.poly([[410, 180], [436, 162], [462, 180]], 0x120e20); p.rect(416, 180, 40, 50, 0x120e20);
  p.rect(36, 144, 4, 84, 0x120e20); p.rect(18, 144, 40, 2, 0x120e20); p.line(38, 160, 26, 226, 0x120e20); p.line(38, 160, 50, 226, 0x120e20);
};
export const titleBackdrop: Backdrop = standIn;
