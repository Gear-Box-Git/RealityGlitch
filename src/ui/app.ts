import { InputHub, type Nav, type NavKind } from '../input/input.ts';
import { INK } from '../render/palette.ts';
import { text, textWidth } from '../render/font.ts';
import { Pix } from '../render/pix.ts';
import { TICK } from '../sim/types.ts';
import { SILENT, type AudioPort } from './audio.ts';
import { loadSettings, saveSettings, type Settings } from './settings.ts';
import { AMBER, H, W } from './widgets.ts';

/** The part of the stage the camera shows, for the presenter to scale up under the HUD. */
export interface StageView { pix: Pix; x: number; y: number; w: number; h: number; }

export interface Screen {
  readonly name: string;
  /** Overlays leave the screen below them on show. */
  readonly overlay?: boolean;
  /** One press. Presses left over when the screen changes are dropped. */
  nav(app: App, n: Nav): void;
  /** Once per 60 Hz tick while on top. */
  tick?(app: App): void;
  draw(p: Pix, app: App): void;
  /** `live` is false when something covers it and it has not moved. */
  stage?(app: App, live: boolean): StageView | null;
  enter?(app: App): void;
  hidden?(app: App): void;
}

/** Provided by the desktop shell's preload script; absent in a browser. */
export interface DesktopShell { quit?(): void; toggleFullscreen?(): void; }
declare global { interface Window { desktop?: DesktopShell; } }

interface Hot { x: number; y: number; w: number; h: number; click: () => void; hover?: () => void; }

export class App {
  readonly hub = new InputHub();
  readonly hud = new Pix(W, H);
  readonly settings: Settings;
  readonly stack: Screen[] = [];
  /** Seconds since the start, for idle animation. */
  t = 0;
  mouse = { x: -1, y: -1, seen: 0 };
  private hots: Hot[] = [];
  private collecting = false;
  private toast = { text: '', t: 0 };
  private wipe = 0;
  constructor(public audio: AudioPort = SILENT) {
    this.settings = loadSettings();
    this.apply();
  }
  get top(): Screen { return this.stack[this.stack.length - 1]; }
  get calm(): boolean { return this.settings.reduceFlashing; }

  // ---- settings
  private apply(): void {
    const s = this.settings;
    this.hub.bindings = s.bindings;
    this.audio.reduce = s.reduceFlashing;
    this.audio.setVolumes({ master: s.master / 10, music: s.music / 10, sfx: s.sfx / 10 });
  }
  changed(): void { this.apply(); saveSettings(this.settings); }
  setAudio(a: AudioPort): void { this.audio = a; this.apply(); }

  // ---- screens
  push(s: Screen): void { this.stack.push(s); this.entered(s); }
  pop(): void { if (this.stack.length > 1) { this.stack.pop(); this.entered(this.top); } }
  /** Swap the top screen. */
  replace(s: Screen): void { this.stack.pop(); this.stack.push(s); this.entered(s); }
  /** Drop everything above the named screen; it must be there. */
  backTo(name: string): void { while (this.stack.length > 1 && this.top.name !== name) this.stack.pop(); this.entered(this.top); }
  private entered(s: Screen): void {
    this.hots = []; this.hub.capture = null; this.hub.muteHeld();
    if (!s.overlay && !this.calm) this.wipe = 9;
    s.enter?.(this);
  }

  // ---- mouse
  hot(x: number, y: number, w: number, h: number, click: () => void, hover?: () => void): void { if (this.collecting) this.hots.push({ x, y, w, h, click, hover }); }
  private hit(): Hot | undefined {
    const { x, y } = this.mouse;
    return [...this.hots].reverse().find((h) => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h);
  }
  mouseMove(x: number, y: number): void {
    if (Math.abs(x - this.mouse.x) + Math.abs(y - this.mouse.y) < 0.5) return;
    this.mouse = { x, y, seen: this.t };
    this.hit()?.hover?.();
  }
  mouseDown(x: number, y: number): void { this.mouse = { x, y, seen: this.t }; if (!this.hub.capture) { const h = this.hit(); h?.hover?.(); h?.click(); } }
  get overHot(): boolean { return !!this.hit(); }
  /** A press made by clicking a hint. */
  fake(kind: NavKind): void { this.top.nav(this, { kind, dev: this.hub.last, jump: kind === 'ok', repeat: false }); }

  say(s: string): void { this.toast = { text: s, t: 2.6 }; }

  // ---- fullscreen
  get isFullscreen(): boolean { return !!document.fullscreenElement; }
  async toggleFullscreen(): Promise<void> {
    try {
      if (window.desktop?.toggleFullscreen) window.desktop.toggleFullscreen();
      else if (document.fullscreenElement) await document.exitFullscreen();
      else {
        await document.documentElement.requestFullscreen();
        // Lets Escape pause instead of leaving fullscreen, where the browser allows it.
        await (navigator as unknown as { keyboard?: { lock?(k: string[]): Promise<void> } }).keyboard?.lock?.(['Escape'])?.catch(() => {});
      }
    } catch { this.say('PRESS F11 FOR FULLSCREEN'); }
  }

  // ---- loop
  tick(): void {
    this.t += TICK;
    this.toast.t -= TICK;
    if (this.wipe > 0) this.wipe--;
    this.hub.poll();
    for (const n of this.hub.takeNav()) {
      const was = this.top, depth = this.stack.length;
      was.nav(this, n);
      if (this.top !== was || this.stack.length !== depth) break;
    }
    this.top.tick?.(this);
    this.hub.endTick();
  }
  private base(): number { let i = this.stack.length - 1; while (i > 0 && this.stack[i].overlay) i--; return i; }
  stageView(): StageView | null { const i = this.base(); return this.stack[i].stage?.(this, i === this.stack.length - 1) ?? null; }
  draw(): Pix {
    const p = this.hud;
    p.erase(); p.noClip();
    this.hots = [];
    for (let i = this.base(); i < this.stack.length; i++) { this.collecting = i === this.stack.length - 1; this.stack[i].draw(p, this); }
    this.collecting = false;
    if (this.toast.t > 0) { const w = textWidth(this.toast.text) + 16; p.rect(W / 2 - w / 2, 226, w, 15, AMBER); text(p, this.toast.text, W / 2, 230, 0x1a1626, { align: 'c' }); }
    // The letterbox opens onto each new screen.
    if (this.wipe > 0) { const h = Math.round((this.wipe / 9) ** 2 * (H / 2)); p.rect(0, 0, W, h, INK); p.rect(0, H - h, W, h, INK); }
    return p;
  }
  /** The page was hidden. */
  hide(): void { this.hub.release(); for (const s of this.stack.slice()) s.hidden?.(this); this.audio.suspend(); }
  show(): void { this.audio.resume(); }
}
