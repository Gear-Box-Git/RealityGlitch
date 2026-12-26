import type { Nav } from '../../input/input.ts';
import { ACTIONS, ACTION_NAMES, PAD_ACTIONS, bindKey, bindPad, defaultBindings, keyLabel, padLabel, type PadAction } from '../../input/bindings.ts';
import { CREAM, TEXT_DIM } from '../../render/palette.ts';
import { text } from '../../render/font.ts';
import type { Pix } from '../../render/pix.ts';
import type { App, Screen } from '../app.ts';
import { SKILLS, defaultSettings, prefersCalm } from '../settings.ts';
import { AMBER, H, List, PANEL, PANEL_2, W, cap, capWidth, chrome, okBack } from '../widgets.ts';

export class SettingsScreen implements Screen {
  readonly name = 'settings';
  private list = new List([]);
  /** `inMatch` hides what cannot change half-way. */
  constructor(readonly inMatch = false) {}
  enter(app: App): void {
    const s = app.settings, at = this.list.at;
    const vol = (label: string, k: 'master' | 'music' | 'sfx') => ({ label, level: () => s[k], step: (d: number) => { s[k] = Math.max(0, Math.min(10, s[k] + d)); app.changed(); } });
    const flag = (label: string, k: 'reduceFlashing' | 'shake' | 'zoom', gap = 0) => ({ label, gap, value: () => (s[k] ? 'ON' : 'OFF'), step: () => { s[k] = !s[k]; app.changed(); } });
    this.list = new List([
      vol('MAIN VOLUME', 'master'), vol('MUSIC', 'music'), vol('SOUND EFFECTS', 'sfx'),
      flag('REDUCE FLASHING', 'reduceFlashing', 7), flag('SCREEN SHAKE', 'shake'), flag('CAMERA ZOOM', 'zoom'),
      ...(this.inMatch ? [] : [{ label: 'BOTS START AS', value: () => s.botSkill.toUpperCase(), gap: 7, step: (d: number) => { s.botSkill = SKILLS[(SKILLS.indexOf(s.botSkill) + d + 3) % 3]; app.changed(); } }]),
      { label: 'FULLSCREEN', value: () => (app.isFullscreen ? 'ON' : 'OFF'), gap: this.inMatch ? 7 : 0, step: () => void app.toggleFullscreen() },
      { label: 'CONTROLS', value: () => 'CHANGE KEYS AND BUTTONS', ok: () => app.push(new ControlsScreen()) },
      { label: 'RESET SETTINGS', gap: 7, ok: () => { const b = s.bindings; Object.assign(s, defaultSettings(prefersCalm()), { bindings: b }); app.changed(); app.say('SETTINGS RESET'); } },
    ]);
    this.list.at = Math.min(at, this.list.rows.length - 1);
  }
  nav(app: App, n: Nav): void { if (n.kind === 'back' || n.kind === 'pause') { app.audio.ui('back'); app.pop(); } else this.list.nav(app, n.kind); }
  draw(p: Pix, app: App): void {
    p.rect(0, 0, W, H, PANEL); p.rect(70, 0, 340, H, PANEL_2);
    this.list.draw(p, app, 70, 34, 340, { rowH: 18 });
    chrome(p, app, 'SETTINGS', okBack(app, 'CHANGE', 'BACK'));
  }
}

const COLS = ['LEFT', 'ARROWS', 'MIDDLE', 'CONTROLLER'];
const X0 = 104, CW = 90, Y0 = 62, RH = 19;
/** A table of every action on every device; pick a cell, then press the new key or button. */
export class ControlsScreen implements Screen {
  readonly name = 'controls';
  private c = 0;
  private r = 0;
  private waiting = false;
  private denied = '';
  enter(): void { this.waiting = false; }
  private canPad(r: number): boolean { return r >= 4; }
  private begin(app: App): void {
    app.audio.ui('ok'); this.denied = '';
    if (this.r === ACTIONS.length) { app.settings.bindings = defaultBindings(); app.changed(); app.say('CONTROLS RESET'); return; }
    if (this.c === 3 && !this.canPad(this.r)) return;
    this.waiting = true;
    app.hub.capture = ({ key, button }) => {
      const b = app.settings.bindings, a = ACTIONS[this.r];
      // Someone with only a controller must be able to back out of a keyboard cell.
      if (key === 'Escape' || button === 9 || (this.c !== 3 && button === 1)) { this.end(app); return; }
      if ((this.c === 3) !== (button !== undefined)) return;
      const ok = this.c === 3 ? bindPad(b, a as PadAction, button!) : bindKey(b, this.c, a, key!);
      if (!ok) { this.denied = 'THAT ONE IS TAKEN BY THE SYSTEM. TRY ANOTHER'; app.audio.ui('error'); return; }
      app.changed(); app.audio.ui('start'); this.end(app);
    };
  }
  private end(app: App): void { app.hub.capture = null; this.waiting = false; app.hub.muteHeld(); }
  nav(app: App, n: Nav): void {
    if (this.waiting) return;
    const rows = ACTIONS.length + 1;
    if (n.kind === 'back' || n.kind === 'pause') { app.audio.ui('back'); app.pop(); return; }
    if (n.kind === 'ok') { this.begin(app); return; }
    if (n.kind === 'up') this.r = (this.r + rows - 1) % rows;
    else if (n.kind === 'down') this.r = (this.r + 1) % rows;
    else if (n.kind === 'left') this.c = (this.c + 3) % 4;
    else if (n.kind === 'right') this.c = (this.c + 1) % 4;
    else return;
    if (this.c === 3 && this.r < 4) this.r = n.kind === 'up' ? rows - 1 : 4;
    app.audio.ui('move');
  }
  draw(p: Pix, app: App): void {
    p.rect(0, 0, W, H, PANEL);
    const b = app.settings.bindings, pad = app.hub.pads.find((x) => x), style = pad?.style ?? 'generic';
    COLS.forEach((s, c) => { p.rect(X0 + c * CW, 30, CW - 4, 190, PANEL_2); text(p, s, X0 + c * CW + (CW - 4) / 2, 38, AMBER, { align: 'c' }); text(p, c < 3 ? 'KEYS' : '', X0 + c * CW + (CW - 4) / 2, 48, TEXT_DIM, { align: 'c' }); });
    ACTIONS.forEach((a, r) => {
      const y = Y0 + r * RH + (r > 3 ? 6 : 0);
      text(p, ACTION_NAMES[a], 14, y + 6, CREAM);
      for (let c = 0; c < 4; c++) {
        const x = X0 + c * CW, on = this.r === r && this.c === c;
        if (c === 3 && !this.canPad(r)) { if (r === 1) { text(p, 'STICK OR', x + 43, y + 12, TEXT_DIM, { align: 'c' }); text(p, 'D-PAD', x + 43, y + 23, TEXT_DIM, { align: 'c' }); } continue; }
        if (on) p.rect(x, y, CW - 4, RH, this.waiting ? 0x7a4a14 : 0x4a4470);
        if (on && this.waiting) { text(p, c === 3 ? 'BUTTON?' : 'KEY?', x + 43, y + 6, CREAM, { align: 'c' }); continue; }
        const labels = c === 3 ? b.pad[PAD_ACTIONS[r - 4]].map((n) => padLabel(n, style)) : b.keys[c][a].map(keyLabel);
        const total = labels.reduce((n, l) => n + capWidth(l) + 3, -3);
        let lx = x + Math.round((CW - 4 - total) / 2);
        for (const l of labels) lx += cap(p, l, lx, y + 4) + 3;
        app.hot(x, y, CW - 4, RH, () => { if (!this.waiting) this.begin(app); }, () => { if (!this.waiting) { this.r = r; this.c = c; } });
      }
    });
    const on = this.r === ACTIONS.length;
    if (!this.waiting) { p.rect(X0, 228, 160, 17, on ? CREAM : PANEL_2); text(p, 'RESET ALL CONTROLS', X0 + 80, 233, on ? 0x1a1626 : CREAM, { align: 'c' }); }
    app.hot(X0, 228, 160, 17, () => { if (!this.waiting) this.begin(app); }, () => { if (!this.waiting) this.r = ACTIONS.length; });
    if (this.waiting) text(p, this.denied || (this.c === 3 && !pad ? 'NO CONTROLLER FOUND. ESC TO CANCEL' : `PRESS THE NEW ONE, OR ${app.hub.last.kind === 'pad' ? padLabel(9, style) : 'ESC'} TO CANCEL`), W - 14, 233, AMBER, { align: 'r' });
    chrome(p, app, 'CONTROLS', this.waiting ? [] : okBack(app, 'CHANGE', 'BACK'), 'ESC OR START PAUSES A MATCH');
  }
}
