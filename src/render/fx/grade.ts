import type { Color, Pix } from '../pix.ts';
import { mix } from '../pix.ts';

/** Purple night of the pin scene, by brightness of the colour it replaces. */
const RAMP: [number, Color][] = [
  [0, 0x08031a], [0.1, 0x10061e], [0.25, 0x280a44], [0.35, 0x360f54], [0.43, 0x541668], [0.52, 0x6c1c74], [0.62, 0xb8348c], [0.75, 0xd83c90], [0.93, 0xff48ac], [1, 0xffa8dc],
];
const ramp = (l: number): Color => {
  for (let i = 1; i < RAMP.length; i++) if (l <= RAMP[i][0]) return mix(RAMP[i - 1][1], RAMP[i][1], (l - RAMP[i - 1][0]) / (RAMP[i][0] - RAMP[i - 1][0]));
  return RAMP[RAMP.length - 1][1];
};

/** Where one colour goes when reality is fully wrong. Lamps, cores and skin keep some of their own warmth. */
export function glitched(c: Color): Color {
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255, hi = Math.max(r, g, b), lo = Math.min(r, g, b);
  const l = (r * 0.3 + g * 0.59 + b * 0.11) / 255, sat = hi ? (hi - lo) / hi : 0;
  const warm = Math.max(0, Math.min(1, (r - b) / 110));
  let to = ramp(l);
  // Pale warm light (the sun) turns to dusty pink rather than neon.
  to = mix(to, 0xeb9dc7, warm * Math.max(0, Math.min(1, (l - 0.6) * 4)));
  const magenta = r > 150 && b > 90 && g < Math.min(r, b) * 0.75;
  // Gold stays gold, so cores can always be found; violet cloth is already the right colour.
  const gold = Math.max(0, Math.min(1, (Math.min(r, g) - b) / 80)) * 0.85, violet = 0.6 * Math.max(0, Math.min(1, (b - g - 16) / 40)) * Math.max(0, Math.min(1, (r - g + 4) / 12));
  return mix(to, c, magenta ? 1 : Math.max(gold, violet, Math.min(0.72, warm * sat * 0.95)));
}

const N = 1 << 15;
let full: Uint32Array | null = null;
/** Quantised source colours and their graded partners, both in buffer byte order. */
function table(): Uint32Array {
  if (full) return full;
  full = new Uint32Array(N);
  for (let i = 0; i < N; i++) {
    const c = glitched((((i & 31) << 3) | 4) << 16 | (((i >> 5 & 31) << 3) | 4) << 8 | ((i >> 10 & 31) << 3) | 4);
    full[i] = (0xff000000 | (c & 255) << 16 | (c & 0xff00) | c >>> 16) >>> 0;
  }
  return full;
}

/** A lookup table over 15-bit colour, rebuilt only when the strength moves by a visible step. */
export class Grade {
  private lut = new Uint32Array(N);
  private built = -1;
  strength = 0;
  apply(p: Pix): void {
    const k = Math.round(this.strength * 32) * 8;
    if (k <= 0) return;
    const lut = this.lut;
    if (k !== this.built) {
      const t = table(), n = 256 - k;
      this.built = k;
      for (let i = 0; i < N; i++) {
        const v = t[i], r = ((i & 31) << 3) | 4, g = ((i >> 5 & 31) << 3) | 4, b = ((i >> 10) << 3) | 4;
        lut[i] = (0xff000000 | ((v >> 16 & 255) * k + b * n) >> 8 << 16 | ((v >> 8 & 255) * k + g * n) >> 8 << 8 | ((v & 255) * k + r * n) >> 8) >>> 0;
      }
    }
    const d = p.data;
    for (let i = 0, e = d.length; i < e; i++) { const v = d[i]; d[i] = lut[(v >>> 3 & 31) | (v >>> 6 & 0x3e0) | (v >>> 9 & 0x7c00)]; }
  }
}
