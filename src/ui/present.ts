import { WORLD_H, WORLD_W } from '../sim/types.ts';
import type { Pix } from '../render/pix.ts';
import type { StageView } from './app.ts';
import { fit } from './loop.ts';

type Surface = { c: HTMLCanvasElement; x: CanvasRenderingContext2D };
const surface = (w: number, h: number): Surface => { const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, x: c.getContext('2d')! }; };

/** Puts the stage and the HUD on the page as crisp, even pixels at any window size. */
export class Presenter {
  private ctx: CanvasRenderingContext2D;
  private stage = surface(WORLD_W, WORLD_H);
  private hud = surface(480, 270);
  private mid = surface(1, 1);
  private box = fit(480, 270);
  private dpr = 1;
  constructor(readonly canvas: HTMLCanvasElement) { this.ctx = canvas.getContext('2d', { alpha: false })!; this.resize(); }
  /** Returns true when the picture changed size and needs drawing again. */
  resize(): boolean {
    const dpr = devicePixelRatio || 1, b = fit(Math.floor(innerWidth * dpr), Math.floor(innerHeight * dpr)), c = this.canvas;
    if (c.width === b.w && c.height === b.h && this.box.x === b.x && this.box.y === b.y && dpr === this.dpr) return false;
    this.box = b; this.dpr = dpr;
    c.width = b.w; c.height = b.h;
    Object.assign(c.style, { left: `${b.x / dpr}px`, top: `${b.y / dpr}px`, width: `${b.w / dpr}px`, height: `${b.h / dpr}px` });
    return true;
  }
  /** Page position to HUD pixels. */
  toHud(px: number, py: number): [number, number] {
    const b = this.box, d = this.dpr;
    return [((px * d - b.x) / b.w) * 480, ((py * d - b.y) / b.h) * 270];
  }
  private load(s: Surface, p: Pix): void { s.x.putImageData(new ImageData(p.bytes as Uint8ClampedArray<ArrayBuffer>, p.w, p.h), 0, 0); }

  /**
   * Whole scales copy pixels straight across. Others go up to the next whole scale with hard edges, then
   * down smoothly, which keeps every pixel the same size instead of some columns being fatter than others.
   */
  private blit(s: Surface, sx: number, sy: number, sw: number, sh: number, dy: number, dh: number, quick: boolean): void {
    const g = this.ctx, dw = this.box.w, k = dw / sw;
    if (quick || k < 1 || Math.abs(k - Math.round(k)) < 0.002) { g.imageSmoothingEnabled = k < 1; g.drawImage(s.c, sx, sy, sw, sh, 0, dy, dw, dh); return; }
    const n = Math.ceil(k), m = this.mid, mw = Math.round(sw * n), mh = Math.round(sh * n);
    if (m.c.width < mw || m.c.height < mh) { m.c.width = Math.max(m.c.width, mw); m.c.height = Math.max(m.c.height, mh); }
    m.x.clearRect(0, 0, mw, mh); m.x.imageSmoothingEnabled = false;
    m.x.drawImage(s.c, sx, sy, sw, sh, 0, 0, mw, mh);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(m.c, 0, 0, mw, mh, 0, dy, dw, dh);
  }
  show(view: StageView | null, hud: Pix): void {
    const g = this.ctx, { w, h } = this.box;
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    if (view) {
      this.load(this.stage, view.pix);
      const sh = Math.round((w * WORLD_H) / WORLD_W), top = Math.floor((h - sh) / 2);
      // Between its two resting sizes the camera is moving, and speed matters more than even pixels.
      this.blit(this.stage, view.x, view.y, view.w, view.h, top, sh, view.w !== 480 && view.w !== WORLD_W);
    }
    this.load(this.hud, hud);
    this.blit(this.hud, 0, 0, 480, 270, 0, h, false);
  }
}
