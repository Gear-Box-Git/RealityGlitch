import type { Color, Pix } from '../pix.ts';

/** Light comes from the right and a little above, whichever way a figure faces. */
const LX = 0.86, LY = -0.5;
const MAX = 64;
const OPAQUE = 0xff000000;

const blend = (a: Color, b: Color, t: number): Color => {
  const k = (t * 256) | 0, n = 256 - k;
  return ((((a >> 16) & 255) * n + ((b >> 16) & 255) * k) >> 8 << 16) | ((((a >> 8) & 255) * n + ((b >> 8) & 255) * k) >> 8 << 8) | (((a & 255) * n + (b & 255) * k) >> 8);
};
/** Stable 0..1 noise for dissolves. */
const grain = (x: number, y: number): number => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/**
 * Scratch buffer a figure is assembled in. It only ever touches the box that was drawn to,
 * and polygons go through fixed arrays, so painting a figure allocates nothing.
 */
export class Sprite {
  readonly data: Uint32Array;
  private readonly px = new Float64Array(MAX);
  private readonly py = new Float64Array(MAX);
  private readonly xa = new Float64Array(MAX);
  private readonly xb = new Float64Array(MAX);
  private n = 0;
  private x0: number; private y0: number; private x1 = 0; private y1 = 0;
  constructor(readonly w: number, readonly h: number) {
    this.data = new Uint32Array(w * h);
    this.x0 = w; this.y0 = h;
  }
  clear(): void {
    for (let y = this.y0; y < this.y1; y++) this.data.fill(0, y * this.w + this.x0, y * this.w + this.x1);
    this.x0 = this.w; this.y0 = this.h; this.x1 = 0; this.y1 = 0;
  }
  /** Add a corner to the polygon being built. */
  pt(x: number, y: number): void { if (this.n < MAX) { this.px[this.n] = x; this.py[this.n++] = y; } }

  private cross(wy: number, dx: number, dy: number, out: Float64Array): number {
    const { px, py, n } = this;
    let c = 0;
    wy -= dy;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ay = py[i], by = py[j];
      if (ay <= wy !== by <= wy) {
        const x = px[i] + ((wy - ay) / (by - ay)) * (px[j] - px[i]) + dx;
        let k = c++;
        while (k > 0 && out[k - 1] > x) { out[k] = out[k - 1]; k--; }
        out[k] = x;
      }
    }
    return c;
  }
  private run(y: number, a: number, b: number, c: number): void {
    if (a < 0) a = 0;
    if (b > this.w) b = this.w;
    if (a >= b) return;
    if (a < this.x0) this.x0 = a;
    if (b > this.x1) this.x1 = b;
    if (y < this.y0) this.y0 = y;
    if (y >= this.y1) this.y1 = y + 1;
    const o = y * this.w;
    for (let i = o + a; i < o + b; i++) this.data[i] = c;
  }
  /** Fill the polygon. With a second tone, everything but a strip `d` px deep on the shaded side gets it. */
  fill(dark: Color, light: Color = dark, d = 0): void {
    const { py, n, xa, xb } = this;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) { if (py[i] < lo) lo = py[i]; if (py[i] > hi) hi = py[i]; }
    const y0 = Math.max(0, Math.floor(lo)), y1 = Math.min(this.h - 1, Math.ceil(hi)), two = light !== dark;
    const cd = (OPAQUE | dark) >>> 0, cl = (OPAQUE | light) >>> 0;
    for (let y = y0; y <= y1; y++) {
      const na = this.cross(y + 0.5, 0, 0, xa);
      if (!na) continue;
      const nb = two ? this.cross(y + 0.5, LX * d, LY * d, xb) : 0;
      for (let i = 0; i + 1 < na; i += 2) {
        const a = Math.round(xa[i]), b = Math.max(a + 1, Math.round(xa[i + 1]));
        this.run(y, a, b, cd);
        for (let j = 0; j + 1 < nb; j += 2) this.run(y, Math.max(a, Math.round(xb[j])), Math.min(b, Math.round(xb[j + 1])), cl);
      }
    }
    this.n = 0;
  }
  /**
   * A limb of two bones with a mitred joint, so knees and elbows stay solid when they bend.
   * The half facing the light takes the lighter tone.
   */
  limb(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, wa: number, wb: number, wc: number, dark: Color, light: Color = dark): void {
    const l1 = Math.hypot(bx - ax, by - ay) || 1, l2 = Math.hypot(cx - bx, cy - by) || 1;
    const n1x = -(by - ay) / l1, n1y = (bx - ax) / l1, n2x = -(cy - by) / l2, n2y = (cx - bx) / l2;
    let mx = n1x + n2x, my = n1y + n2y;
    const ml = Math.hypot(mx, my) || 1;
    mx /= ml; my /= ml;
    const s = 0.5 / Math.max(0.7, mx * n1x + my * n1y);
    mx *= s * wb; my *= s * wb;
    const ox = n1x * wa / 2, oy = n1y * wa / 2, ex = n2x * wc / 2, ey = n2y * wc / 2;
    this.pt(ax + ox, ay + oy); this.pt(bx + mx, by + my); this.pt(cx + ex, cy + ey);
    this.pt(cx - ex, cy - ey); this.pt(bx - mx, by - my); this.pt(ax - ox, ay - oy);
    this.fill(dark);
    if (light === dark) return;
    const q = -(cy - ay) * LX + (cx - ax) * LY >= 0 ? 1 : -1, i = -0.1 * q;
    this.pt(ax + ox * q, ay + oy * q); this.pt(bx + mx * q, by + my * q); this.pt(cx + ex * q, cy + ey * q);
    this.pt(cx + ex * i, cy + ey * i); this.pt(bx + mx * i, by + my * i); this.pt(ax + ox * i, ay + oy * i);
    this.fill(light);
  }
  /** Chunky octagon, for hands. */
  blob(x: number, y: number, r: number, dark: Color, light: Color = dark): void {
    const c = r * 0.45;
    this.pt(x - c, y - r); this.pt(x + c, y - r); this.pt(x + r, y - c); this.pt(x + r, y + c);
    this.pt(x + c, y + r); this.pt(x - c, y + r); this.pt(x - r, y + c); this.pt(x - r, y - c);
    this.fill(dark, light, r * 0.7);
  }
  /** The warm 1px edge: every pixel with nothing on its right. */
  rim(c: Color, a: number): void {
    const { data: d, w } = this;
    for (let y = this.y0; y < this.y1; y++) {
      const o = y * w;
      for (let i = o + this.x0, e = o + this.x1; i < e; i++) {
        if (d[i] !== 0 && (i + 1 >= e || d[i + 1] === 0)) d[i] = (OPAQUE | blend(d[i] & 0xffffff, c, a)) >>> 0;
      }
    }
  }
  /** Knock out rows, and nudge others, for a broken-signal look. */
  stripes(seed: number): void {
    for (let y = this.y0; y < this.y1; y++) if (y % 3 === 2 || grain(y, seed) < 0.12) this.data.fill(0, y * this.w + this.x0, y * this.w + this.x1);
  }
  /**
   * Lay the sprite down with its origin at buffer x,y. `gone` 0..1 dissolves it into sliding
   * blocks. Rows on the far side of `water` (in buffer y) are only hinted at.
   */
  stamp(dst: Pix, x: number, y: number, alpha: number, gone = 0, cell = 2, water = Infinity, tint = -1): void {
    const { data: d, w } = this;
    for (let j = this.y0; j < this.y1; j++) {
      const ty = y + j;
      if (ty < 0 || ty >= dst.h) continue;
      const a = ty >= water ? alpha * 0.16 : alpha, o = j * w, cj = (j / cell) | 0;
      const slide = gone > 0 ? Math.round((grain(cj, 7) - 0.5) * gone * gone * 26 * cell) : 0;
      let i = this.x0;
      while (i < this.x1) {
        const v = d[o + i];
        if (v === 0) { i++; continue; }
        let e = i + 1;
        if (gone > 0) {
          const ci = (i / cell) | 0;
          while (e < this.x1 && d[o + e] === v && ((e / cell) | 0) === ci) e++;
          if (grain(ci, cj) < gone * 1.05) { i = e; continue; }
        } else while (e < this.x1 && d[o + e] === v) e++;
        dst.span(ty, x + i + slide, x + e + slide, tint >= 0 ? tint : v & 0xffffff, a);
        i = e;
      }
    }
  }
}
