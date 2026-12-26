import type { Color, Pix } from './pix.ts';

/** Original 5x7 pixel font. Each glyph is seven rows of five bits. */
const G: Record<string, string> = {
  A: '0e11111f111111', B: '1e11111e11111e', C: '0f10101010100f', D: '1e11111111111e', E: '1f10101e10101f', F: '1f10101e101010',
  G: '0f10101311110f', H: '1111111f111111', I: '0e04040404040e', J: '0702020202120c', K: '11121418141211', L: '1010101010101f',
  M: '111b1515111111', N: '11191513111111', O: '0e11111111110e', P: '1e11111e101010', Q: '0e11111115120d', R: '1e11111e141211',
  S: '0f10100e01011e', T: '1f040404040404', U: '1111111111110e', V: '11111111110a04', W: '11111115151b11', X: '11110a040a1111',
  Y: '11110a04040404', Z: '1f01020408101f', '0': '0e11131519110e', '1': '040c040404040e', '2': '0e11010204081f', '3': '1e01010e01011e',
  '4': '02060a121f0202', '5': '1f101e0101110e', '6': '0608101e11110e', '7': '1f010204080808', '8': '0e11110e11110e', '9': '0e11110f01020c',
  '.': '00000000000c0c', ',': '00000000040408', ':': '000c0c000c0c00', '/': '01010204081010', '-': '0000001f000000', '+': '0004041f040400',
  '!': '04040404040004', '?': '0e110102040004', "'": '04040800000000', '(': '02040808080402', ')': '08040202020408', '%': '18190204081303',
  '&': '0c12140815120d', '>': '08040201020408', '<': '02040810080402', '=': '00001f001f0000', '#': '0a0a1f0a1f0a0a', '"': '0a0a0000000000', '_': '0000000000001f', '*': '00150e1f0e1500',
};
const rows = new Map(Object.entries(G).map(([k, v]) => [k, v.match(/../g)!.map((h) => parseInt(h, 16))]));

export const textWidth = (s: string, scale = 1, gap = 1) => (s.length * (5 + gap) - gap) * scale;

/** Draw text with x as its left, centre or right edge. Lower case is drawn as capitals. */
export function text(p: Pix, s: string, x: number, y: number, c: Color, o: { scale?: number; align?: 'l' | 'c' | 'r'; gap?: number; shadow?: Color } = {}): void {
  const k = o.scale ?? 1, gap = o.gap ?? 1, w = textWidth(s, k, gap);
  let cx = Math.round(o.align === 'c' ? x - w / 2 : o.align === 'r' ? x - w : x);
  if (o.shadow !== undefined) text(p, s, cx, y + k, o.shadow, { scale: k, gap });
  for (const ch of s.toUpperCase()) {
    const g = rows.get(ch);
    if (g) for (let r = 0; r < 7; r++) for (let b = 0; b < 5; b++) if (g[r] & (16 >> b)) p.rect(cx + b * k, y + r * k, k, k, c);
    cx += (5 + gap) * k;
  }
}
