import { mix, type Color, type Pix } from '../render/pix.ts';

/**
 * Original title lettering: square capitals on an 11x16 grid with nicked corners.
 * Each letter is a width and a list of x,y,w,h blocks.
 */
const L: Record<string, [number, number[][]]> = {
  T: [10, [[0, 0, 10, 3], [3, 3, 4, 13]]],
  H: [11, [[0, 0, 3, 16], [8, 0, 3, 16], [3, 6, 5, 3]]],
  E: [9, [[0, 0, 9, 3], [0, 3, 3, 10], [3, 6, 4, 3], [0, 13, 9, 3]]],
  R: [11, [[0, 0, 9, 3], [0, 3, 3, 13], [8, 1, 3, 7], [3, 7, 6, 3], [6, 10, 3, 2], [8, 11, 3, 5]]],
  A: [11, [[2, 0, 7, 1], [1, 1, 9, 2], [0, 3, 3, 13], [8, 3, 3, 13], [3, 8, 5, 3]]],
  L: [9, [[0, 0, 3, 16], [3, 13, 6, 3]]],
  I: [3, [[0, 0, 3, 16]]],
  Y: [11, [[0, 0, 3, 7], [8, 0, 3, 7], [1, 7, 9, 2], [4, 9, 3, 7]]],
  G: [11, [[1, 0, 9, 1], [0, 1, 11, 2], [8, 3, 3, 1], [0, 3, 3, 10], [6, 7, 5, 3], [8, 10, 3, 3], [0, 13, 11, 2], [1, 15, 9, 1]]],
  C: [11, [[1, 0, 9, 1], [0, 1, 11, 2], [8, 3, 3, 2], [0, 3, 3, 10], [8, 11, 3, 2], [0, 13, 11, 2], [1, 15, 9, 1]]],
};
const GAP = 1.5, SPACE = 8.5;
const TITLE = 'THE REALITY GLITCH';
export const LOGO_W = Math.round(2 * [...TITLE].reduce((n, c) => n + (c === ' ' ? SPACE - GAP : L[c][0] + GAP), -GAP));
const FACE: Color = 0xfff4d8, FOOT: Color = 0xffd890;

/** `slip` 0..1 pushes one slice of the word GLITCH sideways. */
export function drawLogo(p: Pix, x: number, y: number, shadow: Color, slip = 0): void {
  for (const pass of [0, 1]) {
    let cx = x, n = 0;
    for (const ch of TITLE) {
      n++;
      if (ch === ' ') { cx += (SPACE - GAP) * 2; continue; }
      const [w, blocks] = L[ch];
      for (const [bx, by, bw, bh] of blocks) for (let r = by; r < by + bh; r++) {
        const off = n > 12 && r >= 5 && r < 8 ? Math.round(slip * 3) * 2 : 0, px = Math.round(cx) + bx * 2 + off, py = y + r * 2;
        if (!pass) { p.rect(px + 2, py + 2, bw * 2, 3, shadow); p.rect(px, py + 2, bw * 2, 3, shadow); } else p.rect(px, py, bw * 2, 2, r > 10 ? FOOT : FACE);
      }
      cx += (w + GAP) * 2;
    }
  }
}
export const shade = (c: Color, k: number): Color => mix(c, 0x000000, k);
