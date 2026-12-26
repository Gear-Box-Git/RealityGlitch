/**
 * Software pixel buffer. Everything on screen is drawn here with hard edges, so there is
 * never any anti-aliasing, and the same code renders in the browser and in Node for tests.
 * Colours are 0xRRGGBB. Coordinates are world pixels, offset by the camera (ox, oy).
 */
export type Color = number;
export type Pt = readonly [number, number];
const abgr = (c: Color) => (0xff000000 | ((c & 0xff) << 16) | (c & 0xff00) | (c >>> 16)) >>> 0;

export const mix = (a: Color, b: Color, t: number): Color => {
  const f = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (f(16) << 16) | (f(8) << 8) | f(0);
};

export class Pix {
  readonly data: Uint32Array;
  /** Camera offset: world x,y that lands on buffer 0,0. */
  ox = 0; oy = 0;
  private readonly l: Int16Array;
  private readonly r: Int16Array;
  constructor(readonly w: number, readonly h: number) {
    this.data = new Uint32Array(w * h);
    this.l = new Int16Array(h);
    this.r = new Int16Array(h).fill(w);
  }
  get bytes(): Uint8ClampedArray { return new Uint8ClampedArray(this.data.buffer as ArrayBuffer); }

  // ---- clipping: each row keeps one span, enough for rectangles and discs
  noClip(): void { this.l.fill(0); this.r.fill(this.w); }
  clipDisc(cx: number, cy: number, rad: number): void {
    cx = Math.round(cx - this.ox); cy = Math.round(cy - this.oy);
    for (let y = 0; y < this.h; y++) {
      const d = rad * rad - (y - cy) * (y - cy);
      const s = d > 0 ? Math.round(Math.sqrt(d)) : 0;
      this.l[y] = s ? Math.max(0, cx - s) : 0;
      this.r[y] = s ? Math.max(0, Math.min(this.w, cx + s)) : 0;
    }
  }
  clipRect(x: number, y: number, w: number, h: number): void {
    const x0 = Math.round(x - this.ox), y0 = Math.round(y - this.oy);
    for (let j = 0; j < this.h; j++) {
      const inside = j >= y0 && j < y0 + h;
      this.l[j] = inside ? Math.max(0, x0) : 0;
      this.r[j] = inside ? Math.max(0, Math.min(this.w, x0 + w)) : 0;
    }
  }

  clear(c: Color): void { this.data.fill(abgr(c)); }
  /** Fully transparent (for sprites and the HUD layer). */
  erase(): void { this.data.fill(0); }

  /** Buffer-space span, the primitive under every fill. */
  span(y: number, x0: number, x1: number, c: Color, a = 1): void {
    if (y < 0 || y >= this.h) return;
    if (x0 < this.l[y]) x0 = this.l[y];
    if (x1 > this.r[y]) x1 = this.r[y];
    if (x0 >= x1 || a <= 0) return;
    const o = y * this.w, d = this.data;
    if (a >= 1) { d.fill(abgr(c), o + x0, o + x1); return; }
    const k = Math.round(a * 256), n = 256 - k;
    const cb = (c & 255) * k, cg = ((c >> 8) & 255) * k, cr = ((c >> 16) & 255) * k;
    for (let i = o + x0; i < o + x1; i++) {
      const p = d[i];
      const under = p >>> 24;
      if (under < 255) {
        // On a clear sheet the coats add up, but a halo never becomes solid.
        const keep = (under * n) >> 8, all = Math.min(255, k + keep) || 1, u = k / (k + keep);
        d[i] = (all << 24 | Math.round((p >> 16 & 255) * (1 - u) + (c & 255) * u) << 16 | Math.round((p >> 8 & 255) * (1 - u) + (c >> 8 & 255) * u) << 8 | Math.round((p & 255) * (1 - u) + (c >> 16 & 255) * u)) >>> 0;
        continue;
      }
      d[i] = (0xff000000 | ((((p >> 16) & 255) * n + cb) >> 8) << 16 | ((((p >> 8) & 255) * n + cg) >> 8) << 8 | (((p & 255) * n + cr) >> 8)) >>> 0;
    }
  }
  px(x: number, y: number, c: Color, a = 1): void { x = Math.round(x - this.ox); this.span(Math.round(y - this.oy), x, x + 1, c, a); }
  rect(x: number, y: number, w: number, h: number, c: Color, a = 1): void {
    const x0 = Math.round(x - this.ox), y0 = Math.round(y - this.oy), x1 = Math.round(x + w - this.ox), y1 = Math.round(y + h - this.oy);
    for (let j = Math.max(0, y0); j < Math.min(this.h, y1); j++) this.span(j, x0, x1, c, a);
  }
  disc(cx: number, cy: number, r: number, c: Color, a = 1): void {
    cx = Math.round(cx - this.ox); cy = Math.round(cy - this.oy);
    const R = Math.ceil(r);
    for (let j = -R; j <= R; j++) {
      const d = r * r - j * j;
      if (d <= 0) continue;
      const s = Math.round(Math.sqrt(d));
      this.span(cy + j, cx - s, cx + s, c, a);
    }
  }
  ring(cx: number, cy: number, r: number, thick: number, c: Color, a = 1): void {
    cx = Math.round(cx - this.ox); cy = Math.round(cy - this.oy);
    const R = Math.ceil(r), ri = r - thick;
    for (let j = -R; j <= R; j++) {
      const d = r * r - j * j;
      if (d <= 0) continue;
      const s = Math.round(Math.sqrt(d)), e = ri * ri - j * j, q = e > 0 ? Math.round(Math.sqrt(e)) : 0;
      if (q) { this.span(cy + j, cx - s, cx - q, c, a); this.span(cy + j, cx + q, cx + s, c, a); } else this.span(cy + j, cx - s, cx + s, c, a);
    }
  }
  /** Stepped halo, as around every light in the artifact: flat rings, no gradient. */
  glow(cx: number, cy: number, r: number, c: Color, a = 0.14, steps = 3): void {
    for (let i = 0; i < steps; i++) this.disc(cx, cy, (r * (steps - i)) / steps, c, a);
  }
  /** Even-odd polygon fill, hard edged. */
  poly(pts: readonly Pt[], c: Color, a = 1): void {
    let lo = Infinity, hi = -Infinity;
    for (const p of pts) { if (p[1] < lo) lo = p[1]; if (p[1] > hi) hi = p[1]; }
    const y0 = Math.max(0, Math.floor(lo - this.oy)), y1 = Math.min(this.h - 1, Math.ceil(hi - this.oy));
    const xs: number[] = [];
    for (let y = y0; y <= y1; y++) {
      const wy = y + this.oy + 0.5;
      xs.length = 0;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[j];
        if (ay <= wy !== by <= wy) xs.push(ax + ((wy - ay) / (by - ay)) * (bx - ax) - this.ox);
      }
      if (xs.length > 2) xs.sort((p, q) => p - q);
      else if (xs.length === 2 && xs[0] > xs[1]) { const t = xs[0]; xs[0] = xs[1]; xs[1] = t; }
      for (let i = 0; i + 1 < xs.length; i += 2) this.span(y, Math.round(xs[i]), Math.max(Math.round(xs[i]) + 1, Math.round(xs[i + 1])), c, a);
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, c: Color, a = 1): void {
    x0 = Math.round(x0 - this.ox); y0 = Math.round(y0 - this.oy); x1 = Math.round(x1 - this.ox); y1 = Math.round(y1 - this.oy);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let e = dx + dy;
    for (let n = 0; n < 4000; n++) {
      this.span(y0, x0, x0 + 1, c, a);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * e;
      if (e2 >= dy) { e += dy; x0 += sx; }
      if (e2 <= dx) { e += dx; y0 += sy; }
    }
  }
  /** Tapered limb: a thick line from a to b with widths wa and wb. */
  limb(ax: number, ay: number, bx: number, by: number, wa: number, wb: number, c: Color, a = 1): void {
    const l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l / 2, ny = (bx - ax) / l / 2;
    this.poly([[ax + nx * wa, ay + ny * wa], [bx + nx * wb, by + ny * wb], [bx - nx * wb, by - ny * wb], [ax - nx * wa, ay - ny * wa]], c, a);
  }
  /** Where each row starts in `runs`, and the filled stretches of every row as start, end pairs. */
  private rows: Int32Array | null = null;
  private runs: Int16Array | null = null;
  /** Declare a picture finished. It is then copied by its filled stretches, which is much faster; never draw on it again. */
  seal(): this {
    const { w, h, data: d } = this, rows = new Int32Array(h + 1), runs: number[] = [];
    for (let y = 0; y < h; y++) {
      const o = y * w;
      for (let x = 0; x < w;) {
        if (d[o + x] >>> 24 === 0) { x++; continue; }
        const from = x;
        while (x < w && d[o + x] >>> 24 !== 0) x++;
        runs.push(from, x);
      }
      rows[y + 1] = runs.length;
    }
    this.rows = rows; this.runs = Int16Array.from(runs);
    return this;
  }
  /** Copy opaque pixels of another buffer; x,y is the top-left in world space. `keep` can leave rows out. */
  blit(s: Pix, x: number, y: number, a = 1, keep?: (row: number) => boolean): void {
    const x0 = Math.round(x - this.ox), y0 = Math.round(y - this.oy);
    for (let j = 0; j < s.h; j++) {
      const ty = y0 + j;
      if (ty < 0 || ty >= this.h || (keep && !keep(j))) continue;
      const from = Math.max(0, this.l[ty] - x0), to = Math.min(s.w, this.r[ty] - x0);
      if (s.rows && s.runs && a >= 1) {
        const at = ty * this.w + x0, row = j * s.w, d = this.data, src = s.data;
        for (let k = s.rows[j], end = s.rows[j + 1]; k < end; k += 2) {
          const u = Math.max(from, s.runs[k]), v = Math.min(to, s.runs[k + 1]);
          if (v - u > 32) d.set(src.subarray(row + u, row + v), at + u);
          else for (let i = u; i < v; i++) d[at + i] = src[row + i];
        }
        continue;
      }
      let o = ty * this.w + x0 + from;
      for (let i = from; i < to; i++, o++) {
        const p = s.data[j * s.w + i];
        if (p >>> 24 === 0) continue;
        if (a >= 1) this.data[o] = p;
        else this.span(ty, x0 + i, x0 + i + 1, ((p & 255) << 16) | (p & 0xff00) | ((p >> 16) & 255), a);
      }
    }
  }
  /** Same-size opaque copy that respects the clip: how cached backdrops are laid down. */
  copyRow(s: Pix, sy: number, sx: number, y: number): void {
    const a = this.l[y], b = Math.min(this.r[y], s.w - sx);
    if (b > a) this.data.set(s.data.subarray(sy * s.w + sx + a, sy * s.w + sx + b), y * this.w + a);
  }
}
