import { noInput, type Input } from '../sim/types.ts';
import { ACTIONS, PAD_ACTIONS, defaultBindings, keyLabel, padLabel, padStyle, type Action, type Bindings, type PadAction, type PadStyle } from './bindings.ts';

/** Where a player's input comes from. */
export type Device = { kind: 'keys'; set: number } | { kind: 'pad'; index: number };
export const sameDevice = (a: Device | null, b: Device | null): boolean =>
  !!a && !!b && a.kind === b.kind && (a.kind === 'keys' ? a.set === (b as { set: number }).set : a.index === (b as { index: number }).index);

export type NavKind = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'act' | 'pin' | 'pause';
/** One menu press. `jump` is set when the same press is that device's jump, which is how seats are joined; `esc` when it was the Escape key, which belongs to nobody. */
export interface Nav { kind: NavKind; dev: Device; jump: boolean; repeat: boolean; esc?: boolean; }

const MAX_PADS = 4, DEAD = 0.35, REPEAT_FIRST = 24, REPEAT_NEXT = 7;
const DIRS = ['up', 'down', 'left', 'right'] as const;
interface PadState { id: string; style: PadStyle; buttons: boolean[]; x: number; y: number; }

/**
 * All keyboards and controllers. Keys arrive as events and pads are polled; both become level state
 * for the match (`read`) and a list of presses for menus (`takeNav`). Call `poll` once per tick.
 */
export class InputHub {
  bindings: Bindings = defaultBindings();
  readonly pads: (PadState | null)[] = [null, null, null, null];
  /** Last device touched: prompts show its labels. */
  last: Device = { kind: 'keys', set: 1 };
  /** Set while a rebinding prompt is up: the next raw press goes here instead of anywhere else. */
  capture: ((press: { key?: string; button?: number }) => void) | null = null;
  onActivity: () => void = () => {};
  onPadLost: (index: number) => void = () => {};
  onPadFound: (index: number) => void = () => {};

  private down = new Set<string>();
  /** Pressed since the last tick, so a tap shorter than a tick still counts. */
  private taps = new Set<string>();
  /** Held when a menu closed: ignored for actions until let go. */
  private mute = new Set<string>();
  private nav: Nav[] = [];
  private repeat = new Map<string, number>();

  attach(t: Window): void {
    t.addEventListener('keydown', (e) => {
      // Never eat a shortcut, and never let half of one move a player.
      if (e.ctrlKey || e.metaKey || e.altKey) { if (e.metaKey) this.release(); return; }
      if (/^F\d+$/.test(e.code) || e.code === 'Tab') return;
      e.preventDefault();
      if (!e.repeat) this.press(e.code);
    });
    t.addEventListener('keyup', (e) => {
      // macOS sends no keyup for keys let go while Command is down.
      if (e.key === 'Meta') this.release(); else { this.down.delete(e.code); this.mute.delete(e.code); }
    });
    t.addEventListener('blur', () => this.release());
  }
  /** Let go of everything on the keyboard. */
  release(): void { this.down.clear(); this.taps.clear(); this.mute.clear(); this.repeat.clear(); }

  press(code: string): void {
    this.onActivity();
    if (this.capture) { this.capture({ key: code }); this.mute.add(code); return; }
    this.down.add(code); this.taps.add(code);
    const keys = this.bindings.keys, has = (s: number, a: Action) => keys[s][a].includes(code);
    let set = keys.findIndex((_, s) => ACTIONS.some((a) => has(s, a)));
    if (set >= 0) this.last = { kind: 'keys', set };
    if (code === 'Escape' || (code === 'KeyP' && set < 0)) { this.nav.push({ kind: code === 'Escape' ? 'back' : 'pause', dev: this.last, jump: false, repeat: false, esc: code === 'Escape' }); return; }
    if (set < 0) {
      // Keys that always work in menus, whatever has been rebound.
      const fixed: Record<string, NavKind> = { Enter: 'ok', NumpadEnter: 'ok', Space: 'ok', Backspace: 'back', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
      if (fixed[code]) this.push(fixed[code], this.last.kind === 'keys' ? this.last.set : 1, false);
      return;
    }
    const jump = has(set, 'jump'), dir = DIRS.find((d) => has(set, d));
    if (dir) this.push(dir, set, jump);
    else if (jump) this.push('ok', set, true);
    else this.push(has(set, 'act') ? 'act' : 'pin', set, false);
  }
  private push(kind: NavKind, set: number, jump: boolean): void {
    this.nav.push({ kind, dev: set >= 0 ? { kind: 'keys', set } : this.last, jump, repeat: false });
  }

  /** Once per tick, before reading. */
  poll(): void {
    let list: (Gamepad | null)[] = [];
    try { list = [...(navigator.getGamepads?.() ?? [])]; } catch { /* Blocked by a permissions policy. */ }
    for (let i = 0; i < MAX_PADS; i++) this.pollPad(i, list[i] ?? null);
    for (let s = 0; s < 3; s++) for (const d of DIRS) this.hold(`k${s}${d}`, this.bindings.keys[s][d].some((c) => this.down.has(c)), d, { kind: 'keys', set: s });
  }
  private pollPad(i: number, g: Gamepad | null): void {
    const was = this.pads[i];
    if (!g || g.connected === false) {
      if (was) { this.pads[i] = null; for (const k of [...this.mute]) if (k.startsWith(`p${i}:`)) this.mute.delete(k); this.onPadLost(i); }
      return;
    }
    const buttons = g.buttons.map((b) => b.pressed || b.value > 0.5), dz = (v = 0) => (Math.abs(v) < DEAD ? 0 : v);
    let x = dz(g.axes[0]) || Number(!!buttons[15]) - Number(!!buttons[14]), y = dz(g.axes[1]) || Number(!!buttons[13]) - Number(!!buttons[12]);
    // Pads without the standard mapping report the d-pad as one eight-way axis.
    const hat = g.mapping !== 'standard' ? g.axes[9] : undefined;
    if (hat !== undefined && hat >= -1 && hat <= 1 && !x && !y && Math.abs(hat) > 0.001) {
      const a = (Math.round(((hat + 1) * 7) / 2) * Math.PI) / 4;
      x = Math.round(Math.sin(a)); y = -Math.round(Math.cos(a));
    }
    const st: PadState = { id: g.id, style: padStyle(g.id), buttons, x, y };
    this.pads[i] = st;
    if (!was) { buttons.forEach((b, n) => { if (b) this.mute.add(`p${i}:${n}`); }); this.onPadFound(i); return; }
    const dev: Device = { kind: 'pad', index: i };
    buttons.forEach((b, n) => {
      if (!b) { this.mute.delete(`p${i}:${n}`); return; }
      if (was.buttons[n]) return;
      this.last = dev; this.onActivity();
      if (this.capture) { this.capture({ button: n }); this.mute.add(`p${i}:${n}`); return; }
      const jump = this.bindings.pad.jump.includes(n);
      // Menus use the usual positions: bottom to accept, right to go back.
      if (n === 9) this.nav.push({ kind: 'pause', dev, jump: false, repeat: false });
      else if (n === 0 || (jump && n !== 1)) this.nav.push({ kind: 'ok', dev, jump: true, repeat: false });
      else if (n === 1 || n === 8) this.nav.push({ kind: 'back', dev, jump: false, repeat: false });
      else if (this.bindings.pad.act.includes(n)) this.nav.push({ kind: 'act', dev, jump: false, repeat: false });
      else if (this.bindings.pad.pin.includes(n)) this.nav.push({ kind: 'pin', dev, jump: false, repeat: false });
    });
    const v = Math.abs(y) >= Math.abs(x);
    const go = { up: v && y < -0.5, down: v && y > 0.5, left: !v && x < -0.5, right: !v && x > 0.5 };
    for (const d of DIRS) {
      if (go[d] && !this.repeat.has(`p${i}${d}`)) { this.last = dev; if (!this.capture) this.nav.push({ kind: d, dev, jump: false, repeat: false }); }
      this.hold(`p${i}${d}`, go[d], d, dev);
    }
  }
  /** Auto-repeat for held directions. */
  private hold(id: string, on: boolean, kind: NavKind, dev: Device): void {
    if (!on) { this.repeat.delete(id); return; }
    const n = (this.repeat.get(id) ?? 0) + 1;
    this.repeat.set(id, n);
    if (n >= REPEAT_FIRST && (n - REPEAT_FIRST) % REPEAT_NEXT === 0 && !this.capture) this.nav.push({ kind, dev, jump: false, repeat: true });
  }
  takeNav(): Nav[] { const n = this.nav; this.nav = []; return n; }
  /** Once per tick, after reading. */
  endTick(): void { this.taps.clear(); }

  /** Ignore action buttons that are held right now until they are let go: the press that closed a menu must not jump. */
  muteHeld(): void {
    for (const c of this.down) this.mute.add(c);
    this.taps.clear();
    this.pads.forEach((p, i) => p?.buttons.forEach((b, n) => { if (b) this.mute.add(`p${i}:${n}`); }));
  }

  connected(d: Device): boolean { return d.kind === 'keys' || !!this.pads[d.index]; }
  read(d: Device): Input {
    const i = noInput();
    if (d.kind === 'keys') {
      const k = this.bindings.keys[d.set], on = (c: string) => this.down.has(c) || this.taps.has(c);
      const act = (a: Action) => k[a].some((c) => on(c) && !this.mute.has(c));
      i.x = Number(k.right.some(on)) - Number(k.left.some(on)); i.y = Number(k.down.some(on)) - Number(k.up.some(on));
      i.jump = act('jump'); i.act = act('act'); i.pin = act('pin');
      return i;
    }
    const g = this.pads[d.index];
    if (!g) return i;
    const act = (a: PadAction) => this.bindings.pad[a].some((n) => g.buttons[n] && !this.mute.has(`p${d.index}:${n}`));
    i.x = g.x; i.y = g.y; i.jump = act('jump'); i.act = act('act'); i.pin = act('pin');
    return i;
  }

  style(d: Device): PadStyle { return d.kind === 'pad' ? this.pads[d.index]?.style ?? 'generic' : 'generic'; }
  /** What is printed on the button that does this. */
  label(d: Device, a: Action): string {
    if (d.kind === 'keys') return keyLabel(this.bindings.keys[d.set][a][0]);
    return (PAD_ACTIONS as string[]).includes(a) ? padLabel(this.bindings.pad[a as PadAction][0], this.style(d)) : 'STICK';
  }
  /** Labels for accept and back in menus. */
  navLabel(d: Device, k: 'ok' | 'back'): string {
    if (d.kind === 'pad') return padLabel(k === 'ok' ? 0 : 1, this.style(d));
    if (k === 'back') return 'ESC';
    const s = this.bindings.keys[d.set];
    return keyLabel(s.jump.find((c) => !DIRS.some((x) => s[x].includes(c))) ?? 'Enter');
  }
}
