import { sameDevice, type Device, type Nav } from '../../input/input.ts';
import { CREAM, INK, PLAYER, TEXT_DIM } from '../../render/palette.ts';
import { text, textWidth } from '../../render/font.ts';
import type { Pix } from '../../render/pix.ts';
import { CHARS } from '../../sim/chars.ts';
import type { App, Screen } from '../app.ts';
import { Lineup } from '../lineup.ts';
import { AMBER, BAR, CAST, CAST_EMPTY, H, W, cap, capWidth, castPanel, chrome, figure, menuPose, type Hint } from '../widgets.ts';
import { LevelScreen } from './levels.ts';
import type { MatchSeat } from './match.ts';

const PW = 120, FLOOR = 178;
export class JoinScreen implements Screen {
  readonly name = 'join';
  readonly line: Lineup;
  /** Somebody already in may step down to the empty seats and set the bots. */
  private editor: Device | null = null;
  private edit = -1;
  constructor(app: App, first: Device | null) { this.line = new Lineup(app.settings.botSkill); if (first && app.hub.connected(first)) this.line.join(first); }
  enter(): void { this.line.unready(); this.editor = null; }
  private go(app: App): void {
    if (!this.line.allReady) { app.audio.ui('error'); return; }
    app.audio.ui('ok');
    const seats: MatchSeat[] = this.line.seats.flatMap((s): MatchSeat[] => (s.type === 'closed' ? [] : s.type === 'bot' ? [{ char: s.char, dev: null, skill: s.skill }] : [{ char: s.char, dev: s.dev, skill: this.line.skill }]));
    // People first, so P2 is the second score and wears the number 2.
    app.push(new LevelScreen(seats.sort((a, b) => Number(!a.dev) - Number(!b.dev))));
  }
  private empties(): number[] { return this.line.seats.flatMap((s, i) => (s.type === 'human' ? [] : [i])); }
  /** A click on a seat nobody has: sit there with the keys used last, or the first set still free. */
  private sit(app: App, i: number): void {
    const last = app.hub.last, sets = [last.kind === 'keys' ? last.set : 0, 0, 1, 2], dev = sets.map((set): Device => ({ kind: 'keys', set })).find((d) => this.line.seatOf(d) < 0);
    app.audio.ui(dev && this.line.join(dev, i) >= 0 ? 'start' : 'error');
  }
  private toggleReady(app: App, i: number): void {
    const s = this.line.seats[i];
    if (s.type !== 'human') return;
    if (this.line.allReady) { this.go(app); return; }
    s.ready = !s.ready; app.audio.ui(s.ready ? 'start' : 'back');
  }
  tick(app: App): void {
    this.line.seats.forEach((s, i) => { if (s.type === 'human' && !app.hub.connected(s.dev)) this.line.leave(i); });
    if (this.editor && this.line.seatOf(this.editor) < 0) this.editor = null;
  }
  nav(app: App, n: Nav): void {
    const i = this.line.seatOf(n.dev), k = n.kind, L = this.line;
    if (n.esc) { app.audio.ui('back'); if (this.editor) this.editor = null; else app.pop(); return; }
    if (i < 0) {
      if (k === 'ok' || n.jump) { if (L.join(n.dev) >= 0) app.audio.ui('start'); else app.audio.ui('error'); if (this.edit >= 0 && L.seats[this.edit].type === 'human') this.editor = null; }
      else if (k === 'back') { app.audio.ui('back'); app.pop(); }
      return;
    }
    const s = L.seats[i];
    if (s.type !== 'human') return;
    if (sameDevice(this.editor, n.dev)) {
      const e = this.empties(), at = e.indexOf(this.edit);
      if (at < 0 || k === 'up' || k === 'back' || k === 'act') { this.editor = null; app.audio.ui('back'); return; }
      if (k === 'left' || k === 'right') this.edit = e[(at + (k === 'left' ? e.length - 1 : 1)) % e.length];
      else if (k === 'ok') L.cycleEmpty(this.edit); else if (k === 'pin') L.cycle(this.edit, 1); else return;
      app.audio.ui('move');
      return;
    }
    if (k === 'down') { const e = this.empties(); if (e.length) { this.editor = n.dev; this.edit = e[0]; app.audio.ui('move'); } return; }
    if (k === 'back' || k === 'act') {
      app.audio.ui('back');
      if (s.ready) s.ready = false;
      // The last person out goes back to the menu.
      else if (L.humans === 1) app.pop(); else L.leave(i);
      return;
    }
    if (k === 'pause') { if (!s.ready) this.toggleReady(app, i); else this.go(app); return; }
    if ((k === 'left' || k === 'right') && !s.ready && !n.repeat) { L.cycle(i, k === 'left' ? -1 : 1); app.audio.ui('move'); return; }
    if (k === 'ok' || n.jump) this.toggleReady(app, i);
  }

  draw(p: Pix, app: App): void {
    const L = this.line, all = L.allReady, mouse = app.pointing;
    let num = 0;
    L.seats.forEach((s, i) => {
      const x = i * PW, cx = x + PW / 2, editing = this.editor !== null && this.edit === i;
      castPanel(p, x, BAR, PW, H - BAR * 2, s.type === 'closed' ? CAST_EMPTY : CAST[s.char], FLOOR);
      if (s.type !== 'closed') {
        const live = s.type === 'human', ready = live && s.ready, t = app.t + i * 0.9;
        p.clipRect(x, BAR, PW, H);
        figure(p, menuPose(s.char, t, { run: ready ? 1 : 0, scale: 2 }), cx - 4, FLOOR - (s.char === 'zip' ? 3 : 0), 0xffe9c0);
        p.noClip();
        // Bots stand back in the shade so people read first.
        if (!live) p.rect(x, BAR, PW, FLOOR - BAR, 0x0c0a14, 0.5);
        const c = CHARS[s.char], tag = live ? `P${++num}` : 'BOT';
        p.rect(x + 6, BAR + 6, textWidth(tag, 2) + 8, 19, INK); text(p, tag, x + 10, BAR + 9, live ? CREAM : TEXT_DIM, { scale: 2 });
        if (live) text(p, this.device(s.dev), x + PW - 7, BAR + 9, CREAM, { align: 'r' });
        text(p, c.name, cx, FLOOR + 6, PLAYER[s.char], { align: 'c', scale: 2 });
        text(p, live ? c.blurb : c.actName, cx, FLOOR + 24, TEXT_DIM, { align: 'c' });
        if (live) {
          // The special, with its button, before anyone has to ask.
          const act = app.hub.label(s.dev, 'act'), ax = Math.round(cx - (capWidth(act) + 4 + textWidth(c.actName)) / 2);
          text(p, c.actName, ax + cap(p, act, ax, FLOOR + 63) + 4, FLOOR + 65, TEXT_DIM);
          if (mouse && !all) { cap(p, 'X', x + PW - 18, BAR + 20); app.hot(x + PW - 21, BAR + 17, 17, 17, () => { L.leave(i); app.audio.ui('back'); }); }
          if (!ready) { text(p, '<', x + 8, FLOOR + 9, CREAM); text(p, '>', x + PW - 13, FLOOR + 9, CREAM); }
          app.hot(x, FLOOR + 2, 30, 20, () => { if (!ready) { L.cycle(i, -1); app.audio.ui('move'); } });
          app.hot(x + PW - 30, FLOOR + 2, 30, 20, () => { if (!ready) { L.cycle(i, 1); app.audio.ui('move'); } });
          const key = app.hub.navLabel(s.dev, 'ok'), msg = ready ? 'READY' : 'READY?', w = ready ? textWidth(msg) : capWidth(key) + 5 + textWidth(msg);
          p.rect(x + 8, FLOOR + 40, PW - 16, 19, ready ? PLAYER[s.char] : 0x1c1934);
          if (ready) text(p, msg, cx, FLOOR + 46, 0x1a1626, { align: 'c' }); else { const kx = Math.round(cx - w / 2); text(p, msg, kx + cap(p, key, kx, FLOOR + 44) + 5, FLOOR + 46, CREAM); }
          app.hot(x + 8, FLOOR + 40, PW - 16, 19, () => this.toggleReady(app, i));
          return;
        }
      } else text(p, 'CLOSED', cx, FLOOR + 6, TEXT_DIM, { align: 'c', scale: 2 });
      const label = s.type === 'bot' ? `${s.skill.toUpperCase()} BOT` : 'NO PLAYER';
      p.rect(x + 8, FLOOR + 40, PW - 16, 19, editing ? CREAM : 0x1c1934); if (editing) p.rect(x + 8, FLOOR + 40, 3, 19, AMBER);
      text(p, label, cx, FLOOR + 46, editing ? 0x1a1626 : TEXT_DIM, { align: 'c' });
      if (mouse && L.humans < 3) text(p, 'CLICK TO JOIN', cx, FLOOR + 65, CREAM, { align: 'c' });
      app.hot(x, BAR, PW, H - BAR * 2, () => this.sit(app, i));
      app.hot(x + 8, FLOOR + 40, PW - 16, 19, () => { L.cycleEmpty(i); app.audio.ui('move'); });
    });
    if (all) {
      const d = app.hub.last, k = app.hub.navLabel(d, 'ok');
      p.rect(0, 42, W, 26, INK); p.rect(0, 42, W, 2, AMBER);
      const w = capWidth(k) + 8 + textWidth('ALL READY: CHOOSE A PLACE', 2), x = Math.round((W - w) / 2);
      text(p, 'ALL READY: CHOOSE A PLACE', x + cap(p, k, x, 51) + 8, 49, CREAM, { scale: 2 });
      app.hot(0, 42, W, 26, () => this.go(app));
    }
    chrome(p, app, 'WHO IS PLAYING?', this.hints(app));
    this.invite(p, app);
  }
  /** Which button joins, for each device that is still free. */
  private invite(p: Pix, app: App): void {
    if (this.line.humans === 4 || this.line.allReady) return;
    const free: Device[] = [0, 1, 2].map((set): Device => ({ kind: 'keys', set }));
    app.hub.pads.forEach((q, index) => { if (q) free.push({ kind: 'pad', index }); });
    const keys = [...new Set(free.filter((d) => this.line.seatOf(d) < 0).map((d) => app.hub.navLabel(d, 'ok')))];
    if (!keys.length) return;
    const label = this.line.humans ? 'JOIN IN' : 'PRESS TO JOIN', w = keys.reduce((n, k) => n + capWidth(k) + 4, 0) + textWidth(label) + 20;
    let x = Math.round(W - w);
    p.rect(x, 0, w, BAR, INK); x += 8;
    for (const k of keys) x += cap(p, k, x, 3) + 4;
    text(p, label, x + 2, 5, CREAM);
  }
  private device(d: Device): string { return d.kind === 'pad' ? `PAD ${d.index + 1}` : ['LEFT', 'ARROWS', 'MIDDLE'][d.set]; }
  private hints(app: App): Hint[] {
    const d = app.hub.last, a = app.hub.label(d, 'act'), up = d.kind === 'pad' ? 'STICK' : app.hub.label(d, 'down');
    if (this.editor) return [{ key: app.hub.navLabel(this.editor, 'ok'), label: 'CHANGE BOT' }, { key: app.hub.label(this.editor, 'pin'), label: 'NEXT RIVAL' }, { key: a, label: 'DONE' }];
    return [
      { key: app.hub.navLabel(d, 'back'), label: d.kind === 'pad' && this.line.humans > 1 ? 'LEAVE' : 'BACK', run: () => app.pop() },
      ...(d.kind === 'keys' && this.line.humans > 1 ? [{ key: a, label: 'LEAVE' }] : []),
      ...(this.empties().length ? [{ key: up, label: d.kind === 'pad' ? 'DOWN: SET UP BOTS' : 'SET UP BOTS' }] : []),
    ];
  }
}
