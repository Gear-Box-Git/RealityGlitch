import { Bot, type BotSkill } from '../../bots/bot.ts';
import { sameDevice, type Device, type Nav } from '../../input/input.ts';
import { Camera } from '../../render/camera.ts';
import { CREAM, INK, PLAYER, TEXT_DIM } from '../../render/palette.ts';
import { text } from '../../render/font.ts';
import type { Pix } from '../../render/pix.ts';
import { Renderer } from '../../render/renderer.ts';
import { CHARS } from '../../sim/chars.ts';
import { TICK, noInput, type CharId, type LevelDef } from '../../sim/types.ts';
import { World } from '../../sim/world.ts';
import type { App, Screen, StageView } from '../app.ts';
import { LEVEL_TRACKS, type Track } from '../audio.ts';
import { Hud } from '../hud.ts';
import { BAR, H, List, PANEL, W, cap, chrome, okBack } from '../widgets.ts';
import { ResultsScreen } from './results.ts';
import { SettingsScreen } from './settings.ts';

export interface MatchSeat { char: CharId; dev: Device | null; skill: BotSkill; }
export interface MatchSetup { level: LevelDef; seats: MatchSeat[]; seed: number; seconds?: number; }

export class MatchScreen implements Screen {
  readonly name = 'match';
  readonly world: World;
  readonly tags: string[];
  private bots: Bot[];
  private renderer: Renderer;
  private camera: Camera;
  private hud: Hud;
  private view: StageView | null = null;
  private overT = 0;
  constructor(readonly app: App, readonly setup: MatchSetup) {
    this.world = new World({ level: setup.level, players: setup.seats.map((s) => ({ char: s.char, bot: !s.dev })), seed: setup.seed, seconds: setup.seconds });
    this.tags = setup.seats.map((s, i) => (s.dev ? `P${i + 1}` : 'BOT'));
    this.bots = setup.seats.map((s, i) => new Bot(i, s.skill));
    this.renderer = new Renderer(this.world, { reduceFlashing: app.calm });
    this.camera = new Camera(app.settings.zoom);
    this.hud = new Hud(this.tags);
  }
  enter(app: App): void {
    this.renderer.opts.reduceFlashing = app.calm; this.camera.zoom = app.settings.zoom;
    app.audio.playMusic(LEVEL_TRACKS.includes(this.setup.level.id) ? (this.setup.level.id as Track) : 'yard');
  }
  /** Seats whose controller has gone. */
  lost(): number[] { return this.setup.seats.flatMap((s, i) => (s.dev && !this.app.hub.connected(s.dev) ? [i] : [])); }
  /** Give a seat to a bot, or to another device. */
  hand(i: number, dev: Device | null): void { this.setup.seats[i].dev = dev; this.world.players[i].bot = !dev; if (!dev) this.tags[i] = 'BOT'; }

  pause(by: string | null = null): void { if (this.app.top === this && !this.world.over) { this.app.push(new PauseScreen(this, by)); this.app.audio.ui('back'); } }
  hidden(): void { this.pause(); }
  /** A match with nobody in it plays on. */
  blurred(): void { if (this.setup.seats.some((s) => s.dev)) this.pause(); }
  nav(_: App, n: Nav): void {
    // The controller's right button is a game button here, so only Start pauses.
    if (n.kind !== 'pause' && !(n.kind === 'back' && n.dev.kind === 'keys')) return;
    const i = this.setup.seats.findIndex((s) => sameDevice(s.dev, n.dev));
    this.pause(i >= 0 ? this.tags[i] : null);
  }
  tick(app: App): void {
    const w = this.world;
    if (this.lost().length && !w.over) { app.push(new ReconnectScreen(this)); return; }
    w.step(w.players.map((p, i) => { const d = this.setup.seats[i].dev; return w.over ? noInput() : d ? app.hub.read(d) : this.bots[p.id].think(w); }));
    const ev = w.drain();
    this.renderer.update(TICK, ev); this.camera.update(w, TICK); this.hud.update(ev, TICK);
    app.audio.handle(ev, w); app.audio.update(w, TICK);
    if (w.over && (this.overT += TICK) > 2) app.replace(new ResultsScreen(this));
  }
  rematch(): void { this.app.replace(new MatchScreen(this.app, { ...this.setup, seed: (Math.random() * 2 ** 31) | 0 })); }

  stage(app: App, live: boolean): StageView {
    if (!live && this.view) return this.view;
    const v = this.camera.view(app.t, app.calm || !app.settings.shake);
    return (this.view = { pix: this.renderer.draw(v), ...v });
  }
  draw(p: Pix, app: App): void { this.hud.draw(p, this.world, this.view ?? this.camera.view(0, true), app.top === this); }
}

export class PauseScreen implements Screen {
  readonly name = 'pause';
  readonly overlay = true;
  readonly freezes = true;
  private list: List;
  constructor(readonly match: MatchScreen, readonly by: string | null) {
    const app = match.app;
    this.list = new List([
      { label: 'RESUME', ok: () => app.pop() },
      { label: 'RESTART MATCH', ok: () => { app.pop(); match.rematch(); } },
      { label: 'SETTINGS', ok: () => app.push(new SettingsScreen(true)) },
      { label: 'LEAVE MATCH', ok: () => app.backTo('menu') },
    ]);
  }
  nav(app: App, n: Nav): void {
    if (n.kind === 'pause' || n.kind === 'back') { app.audio.ui('back'); app.pop(); } else this.list.nav(app, n.kind);
  }
  draw(p: Pix, app: App): void {
    p.rect(0, BAR, W, H - BAR * 2, INK, 0.55);
    p.rect(150, 62, 180, 140, PANEL);
    text(p, 'PAUSED', 160, 74, CREAM, { scale: 2 });
    if (this.by) text(p, `BY ${this.by}`, 320, 81, TEXT_DIM, { align: 'r' });
    this.list.draw(p, app, 150, 104, 180, { rowH: 22 });
    chrome(p, app, `${this.match.setup.level.name}`, okBack(app, 'CHOOSE', 'RESUME'));
  }
}

/** A controller dropped out: wait for it, take the seat with another device, or let a bot play on. */
export class ReconnectScreen implements Screen {
  readonly name = 'reconnect';
  readonly overlay = true;
  readonly freezes = true;
  constructor(readonly match: MatchScreen) {}
  tick(app: App): void { if (!this.match.lost().length) this.done(app); }
  private done(app: App): void { app.replace(new PauseScreen(this.match, null)); }
  nav(app: App, n: Nav): void {
    const i = this.match.lost()[0];
    if (i === undefined) return;
    const free = !this.match.setup.seats.some((s) => sameDevice(s.dev, n.dev));
    if ((n.kind === 'ok' || n.jump) && free) { app.audio.ui('start'); this.match.hand(i, n.dev); }
    else if (n.kind === 'back') { app.audio.ui('back'); this.match.hand(i, null); }
  }
  draw(p: Pix, app: App): void {
    p.rect(0, BAR, W, H - BAR * 2, INK, 0.55);
    p.rect(90, 74, 300, 100, PANEL);
    const i = this.match.lost()[0] ?? 0, s = this.match.setup.seats[i], c = PLAYER[s.char];
    p.rect(90, 74, 4, 100, c);
    text(p, 'CONTROLLER LOST', 108, 86, CREAM, { scale: 2 });
    text(p, `${this.match.tags[i]} ${CHARS[s.char].name}: PLUG IT BACK IN TO CARRY ON`, 108, 112, c);
    text(p, 'OR PRESS JUMP ON A DEVICE NOBODY IS USING', 108, 130, TEXT_DIM);
    const x = 108 + cap(p, app.hub.navLabel(app.hub.last, 'back'), 108, 148) + 5;
    text(p, 'LET A BOT PLAY ON', x, 150, CREAM);
    app.hot(104, 144, 180, 19, () => app.fake('back'));
    chrome(p, app, 'PAUSED', []);
  }
}
