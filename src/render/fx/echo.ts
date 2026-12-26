import { Pix, mix } from '../pix.ts';
import { GLITCH } from '../palette.ts';

const DARK = 0xb23290, LIGHT = 0xff58e0;
/** How a glitch copy is drawn. Echoes are striped, living doubles are whole, and a place to snap back to is hollow. */
export type Ghost = 'striped' | 'whole' | 'hollow';
/** Repaint a figure in magenta, with its own light and shade. */
export function ghost(s: Pix, look: Ghost): Pix {
  const { w, h, data: d } = s, solid = (i: number) => d[i] >>> 24 >= 128;
  let above = new Uint8Array(w), here = new Uint8Array(w);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) here[x] = solid(y * w + x) ? 1 : 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!d[i]) continue;
      const inside = look === 'hollow' && here[x - 1] && here[x + 1] && above[x] && y + 1 < h && solid(i + w);
      if (!here[x] || inside || (look === 'striped' && y % 3 === 2)) { d[i] = 0; continue; }
      const v = d[i], l = ((v & 255) * 0.3 + (v >> 8 & 255) * 0.59 + (v >> 16 & 255) * 0.11) / 255, c = look === 'hollow' ? LIGHT : mix(DARK, LIGHT, Math.min(1, Math.round(l * 5) / 4));
      d[i] = (0xff000000 | (c & 255) << 16 | (c & 0xff00) | c >>> 16) >>> 0;
    }
    [above, here] = [here, above];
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
