import type { Nav } from '../../input/input.ts';
import { CREAM, PLAYER, TEXT_DIM } from '../../render/palette.ts';
import { text, textWidth } from '../../render/font.ts';
import { Pix } from '../../render/pix.ts';
import { CHARS } from '../../sim/chars.ts';
import { LEVELS } from '../../sim/levels/index.ts';
import { CHAR_IDS, WORLD_H, WORLD_W, type LevelDef } from '../../sim/types.ts';
import type { App, Screen } from '../app.ts';
import { Demo } from '../demo.ts';
import { AMBER, PANEL, PANEL_2, W, chrome, okBack, picture } from '../widgets.ts';
import { MatchScreen, type MatchSeat } from './match.ts';

const TW = 64, TH = 32, PER_ROW = 7;
/** One bot match per place, running only while it is being looked at. */
class Thumb {
  private demo: Demo | null = null;
  readonly pix = new Pix(TW, TH);
  constructor(readonly level: LevelDef, readonly calm: boolean) {}
  get(): Demo { return (this.demo ??= new Demo(this.level, { chars: [...CHAR_IDS], seconds: 40 }, this.calm)); }
  shoot(): Pix { const s = this.get().draw(); picture(this.pix, s, 0, 0, s.w, s.h, 0, 0, TW, TH); return s; }
}

export class LevelScreen implements Screen {
  readonly name = 'levels';
  private thumbs: Thumb[] = [];
  /** LEVELS.length means "surprise me". */
  private at: number;
  private n = 0;
  constructor(readonly seats: MatchSeat[], from?: string) { this.at = Math.max(0, LEVELS.findIndex((l) => l.id === from)); }
  enter(app: App): void { app.audio.playMusic('title'); this.thumbs = LEVELS.map((l) => new Thumb(l, app.calm)); this.n = 0; }
  private get shown(): number { return this.at < LEVELS.length ? this.at : flick(this.n); }
  tick(): void { this.n++; this.thumbs[this.shown].get().tick(); }
  nav(app: App, n: Nav): void {
    const c = LEVELS.length + 1, step = { left: -1, right: 1, up: -PER_ROW, down: PER_ROW }[n.kind as 'left'];
    if (step) {
      if (Math.abs(step) === 1) this.at = (this.at + step + c) % c;
      else if (this.at + step >= 0 && this.at + step < c) this.at += step;
      else return;
      app.audio.ui('move');
    } else if (n.kind === 'ok' || n.kind === 'pause') this.go(app);
    else if (n.kind === 'back') { app.audio.ui('back'); app.pop(); }
  }
  private go(app: App): void {
    app.audio.ui('ok');
    const level = LEVELS[this.at] ?? LEVELS[Math.floor(Math.random() * LEVELS.length)];
    // Results may sit below when choosing the next place: a match always replaces it.
    app.stack.pop();
    const setup = { level, seats: this.seats, seed: (Math.random() * 2 ** 31) | 0 };
    if (app.top.name === 'results') app.replace(new MatchScreen(app, setup)); else app.push(new MatchScreen(app, setup));
  }
  draw(p: Pix, app: App): void {
    p.rect(0, 0, W, 270, PANEL);
    const sh = this.shown, big = this.thumbs[sh].shoot();
    // One other place a frame until each has its picture, so opening the screen never stalls.
    if (this.n > 1 && this.n - 2 < LEVELS.length && this.n - 2 !== sh) this.thumbs[this.n - 2].shoot();
    picture(p, big, 0, 0, WORLD_W, WORLD_H, 10, 24, 320, 158);
    const rnd = this.at >= LEVELS.length, l = LEVELS[sh], x = 342;
    text(p, rnd ? 'RANDOM' : l.name, x, 30, CREAM, { scale: textWidth(l.name, 2) > 130 && !rnd ? 1 : 2 });
    text(p, rnd ? 'REALITY DECIDES' : l.caption, x, 52, TEXT_DIM);
    text(p, 'FIVE MINUTES', x, 74, AMBER);
    let person = 0;
    this.seats.forEach((s, i) => { p.rect(x, 92 + i * 15, 7, 7, PLAYER[s.char]); text(p, `${s.dev ? `P${++person}` : 'BOT'} ${CHARS[s.char].name}`, x + 13, 92 + i * 15, s.dev ? CREAM : TEXT_DIM); });
    if (!rnd) text(p, `${this.at + 1} OF ${LEVELS.length}`, x, 174, TEXT_DIM);
    const count = LEVELS.length + 1, x0 = Math.round((W - Math.min(PER_ROW, count) * 66 + 2) / 2), first = Math.max(0, Math.floor(this.at / PER_ROW)) * PER_ROW;
    for (let i = first; i < Math.min(count, first + PER_ROW); i++) {
      const tx = x0 + (i - first) * 66, on = i === this.at, ty = 196;
      if (on) p.rect(tx - 1, ty - 3, TW + 2, TH + 18, CREAM);
      if (i < LEVELS.length) p.blit(this.thumbs[i].pix, tx, ty);
      else { p.rect(tx, ty, TW, TH, PANEL_2); text(p, '?', tx + TW / 2, ty + 6, AMBER, { align: 'c', scale: 3 }); }
      const name = i < LEVELS.length ? LEVELS[i].name : 'RANDOM';
      text(p, short(name), tx + TW / 2, ty + TH + 4, on ? 0x1a1626 : CREAM, { align: 'c' });
      app.hot(tx - 1, ty - 3, 66, TH + 18, () => { if (this.at === i && app.t - this.hoverAt > 0.12) this.go(app); }, () => { if (this.at !== i) { this.at = i; this.hoverAt = app.t; } });
    }
    app.hot(10, 24, 320, 158, () => this.go(app));
    chrome(p, app, 'CHOOSE A PLACE', okBack(app, 'START', 'BACK'), this.seats.length ? `${this.seats.length} RIVALS` : '');
  }
  private hoverAt = 0;
}
/** As many whole words as fit under a thumbnail. */
const short = (s: string): string => s.split(' ').reduce((a, b) => (a.length + 1 + b.length <= 10 ? `${a} ${b}` : a)).slice(0, 10);
/** While "random" is chosen the picture flicks through every place. */
const flick = (n: number) => Math.floor(n / 70) % LEVELS.length;
