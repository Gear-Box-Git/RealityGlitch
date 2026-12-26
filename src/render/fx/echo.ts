import { Pix, mix } from '../pix.ts';
import { GLITCH } from '../palette.ts';

const DARK = 0xb23290, LIGHT = 0xff58e0;
/** Repaint a figure as magenta scan lines: two rows on, one off, with its own light and shade. */
export function stripe(s: Pix): Pix {
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    const i = y * s.w + x, v = s.data[i];
    if (v >>> 24 < 128 || y % 3 === 2) { s.data[i] = 0; continue; }
    const l = ((v & 255) * 0.3 + (v >> 8 & 255) * 0.59 + (v >> 16 & 255) * 0.11) / 255, c = mix(DARK, LIGHT, Math.min(1, Math.round(l * 5) / 4));
    s.data[i] = (0xff000000 | (c & 255) << 16 | (c & 0xff00) | c >>> 16) >>> 0;
  }
  return s;
}
/** An echo thins out row by row in its last second and a half, so nobody is surprised when it goes. */
export function drawEcho(p: Pix, s: Pix, e: { x: number; y: number; w: number; h: number; t: number }): void {
  const left = Math.min(1, e.t / 1.5);
  p.glow(e.x, e.y, 32 * Math.max(0.6, e.h / 44) * (0.5 + left / 2), GLITCH, 0.1);
  const x0 = Math.round(e.x - s.w / 2 - p.ox), y0 = Math.round(e.y - s.h / 2 - p.oy);
  for (let j = 0; j < s.h; j++) {
    if (((Math.floor(j / 3) * 7) % 11) / 11 >= left) continue;
    for (let i = 0; i < s.w; i++) { const v = s.data[j * s.w + i]; if (v) p.span(y0 + j, x0 + i, x0 + i + 1, ((v & 255) << 16) | (v & 0xff00) | (v >> 16 & 255)); }
  }
  // The ledge you can stand on.
  p.rect(e.x - e.w / 2, e.y - e.h / 2, e.w, 1, 0xff8ae4);
}
