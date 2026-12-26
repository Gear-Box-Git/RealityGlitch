import type { Nav } from '../../input/input.ts';
import { ACTION_NAMES, SET_NAMES, padLabel, type Action } from '../../input/bindings.ts';
import { CREAM, GLITCH, GLITCH_LIGHT, PLAYER, TEXT_DIM } from '../../render/palette.ts';
import { text, textWidth } from '../../render/font.ts';
import type { Pix } from '../../render/pix.ts';
import { CHARS } from '../../sim/chars.ts';
import { GLITCHES, glitchById } from '../../sim/glitches.ts';
import { LEVELS } from '../../sim/levels/index.ts';
import { TICK, type CharId, type Player } from '../../sim/types.ts';
import type { World } from '../../sim/world.ts';
import type { App, Screen } from '../app.ts';
import { Demo, glitchScript, type Script } from '../demo.ts';
import { AMBER, H, PANEL, PANEL_2, W, cap, capWidth, chrome, figure, menuPose, okBack, paragraph, picture } from '../widgets.ts';

const place = (w: World, i: number, x: number, carrying = 0, facing: 1 | -1 = 1): Player => Object.assign(w.players[i], { x, carrying, facing });
const near = (t: number, at: number, len = 0.1) => t >= at && t < at + len;
/** One page of words beside a ground-level crop of the stage, shown at one pixel to one. */
interface Page { name: string; tint: number; words: string[]; script?: Script; /** Show the whole height at half size, for moves that go high. */ far?: boolean; }

const SAVE: Page = {
  name: 'SAVE POINT', tint: 0x9ff8f4,
  words: ['TAKE GLOWING CORES TO THE SAVE POINT.', 'STAND ON IT AND THEY BANK ONE BY ONE. ONLY BANKED CORES COUNT.', 'A HIT KNOCKS A CORE LOOSE FOR ANYONE TO GRAB.', 'MOST CORES AFTER FIVE MINUTES WINS.'],
  script: {
    chars: ['vex', 'brick'], seconds: 6,
    setup(w) { place(w, 0, 190, 1); place(w, 1, 432, 3, -1); w.crates.length = 0; },
    play(w, t, i) { const [v, b] = w.players; i[0].x = v.carrying ? Number(v.x < 312) : t > 1.8 ? -1 : 0; i[1].x = b.carrying ? -Number(b.x > 334 && t > 1.2) : t > 4.4 ? 1 : 0; },
  },
};
const PIN: Page = {
  name: 'THE PIN', tint: 0xff8a5a,
  words: ['DROP YOUR PIN AND NO GLITCH APPLIES INSIDE THE BUBBLE.', 'IT LASTS FIVE SECONDS AND HELPS ANYONE STANDING IN IT.', 'IT TAKES 25 SECONDS TO COME BACK. THE PIN BY YOUR SCORE FILLS UP AGAIN.'],
  script: {
    chars: ['vex', 'zip'], seconds: 6.6,
    setup(w) { place(w, 0, 300, 1); place(w, 1, 390, 0, -1); w.crates.length = 0; w.cores.length = 0; },
    play(w, t, i) { i[0].pin = near(t, 0.6); if (t > 1.4 && !w.active.length && t < 5) w.startGlitch(glitchById('gravity')); if (t > 5.4) w.endGlitch('gravity'); i[0].x = t > 2 ? Number(w.players[0].x < 316) : 0; },
  },
};
const RIVALS: Record<CharId, Omit<Page, 'name' | 'tint'>> = {
  vex: {
    words: ['WALL JUMP: PUSH AGAINST A WALL AND JUMP AGAIN.', 'THE DASH GOES ANY WAY YOU POINT AND KNOCKS CORES OUT OF A RIVAL.'],
    script: {
      chars: ['vex', 'brick'], seconds: 4.2,
      setup(w) { place(w, 0, 220); place(w, 1, 372, 2, -1); w.crates.length = 0; w.cores.length = 0; },
      play(w, t, i) { i[0].x = t > 0.4 && t < 3.4 && w.players[0].x < 400 ? 1 : 0; i[0].act = near(t, 0.95); i[0].jump = near(t, 2.2, 0.3); },
    },
  },
  brick: {
    words: ['THE PUNCH SENDS RIVALS FLYING AND THROWS CRATES.', 'SLOW AND HEAVY, SO HARD TO PUSH AROUND.'],
    script: {
      chars: ['brick', 'zip'], seconds: 4.4,
      setup(w) { place(w, 0, 240); place(w, 1, 384, 1, -1); w.crates.splice(1); Object.assign(w.crates[0], { x: 300 }); w.cores.length = 0; },
      play(w, t, i) { i[0].x = (t > 0.4 && t < 0.72) || (t > 1.8 && t < 2.8 && w.players[0].x < 360) ? 1 : 0; i[0].act = near(t, 0.85) || near(t, 2.5); },
    },
  },
  zip: {
    far: true,
    words: ['JUMP AGAIN IN THE AIR. THE FLIP IS A THIRD LIFT.', 'THE BOARD NEVER TOUCHES THE GROUND: IT SLIDES, AND RIDES OVER WATER.'],
    script: {
      chars: ['zip'], seconds: 3.8,
      setup(w) { place(w, 0, 240); w.crates.length = 0; w.cores.length = 0; },
      play(_, t, i) { i[0].x = t > 0.3 && t < 2.2 ? 0.7 : 0; i[0].jump = near(t, 0.6, 0.3) || near(t, 1.05, 0.3); i[0].act = near(t, 1.5); },
    },
  },
  null: {
    words: ['HOLD JUMP TO FLOAT DOWN SLOWLY.', 'BLINK GOES THROUGH WALLS AND RIVALS, AND STEALS A CORE ON THE WAY.'],
    script: {
      chars: ['null', 'brick'], seconds: 4.6,
      setup(w) { place(w, 0, 322); place(w, 1, 396, 2, -1); w.crates.length = 0; w.cores.length = 0; },
      play(_, t, i) { i[0].act = near(t, 0.9); i[0].jump = t > 1.9 && t < 4; i[0].x = t > 0.75 && t < 1 ? 1 : t > 1.9 && t < 3.6 ? -0.6 : 0; },
    },
  },
};
const CONTROLS = 0;
export const PAGES: Page[] = [
  { name: 'CONTROLS', tint: AMBER, words: [] }, SAVE, PIN,
  ...(Object.keys(RIVALS) as CharId[]).map((c) => ({ name: CHARS[c].name, tint: PLAYER[c], ...RIVALS[c] })),
  { name: 'GLITCHES', tint: GLITCH_LIGHT, words: [] },
];
const GLITCH_PAGE = PAGES.length - 1;

export class HowToScreen implements Screen {
  readonly name = 'howto';
  private at = 0;
  private g = 0;
  private demo: Demo | null = null;
  private t = 0;
  constructor(readonly app: App) {}
  private turn(d: number): void { this.at = (this.at + d + PAGES.length) % PAGES.length; this.load(); }
  private load(): void {
    this.t = 0;
    const s = this.at === GLITCH_PAGE ? glitchScript(GLITCHES[this.g].id) : PAGES[this.at].script;
    this.demo = s ? new Demo(LEVELS[0], s, this.app.calm) : null;
  }
  tick(): void { this.t += TICK; this.demo?.tick(); }
  nav(app: App, n: Nav): void {
    const up = n.kind === 'up' || n.kind === 'down';
    if (n.kind === 'back' || n.kind === 'pause') { app.audio.ui('back'); app.pop(); return; }
    if (up) { if (this.at !== GLITCH_PAGE) return; this.g = (this.g + (n.kind === 'up' ? GLITCHES.length - 1 : 1)) % GLITCHES.length; this.load(); }
    else if (n.kind === 'left') this.turn(-1);
    else if (n.kind === 'right') this.turn(1);
    else if (n.kind === 'ok') { if (this.at === PAGES.length - 1) { app.audio.ui('ok'); app.pop(); return; } this.turn(1); } else return;
    app.audio.ui('move');
  }
  draw(p: Pix, app: App): void {
    p.rect(0, 0, W, H, PANEL);
    const pg = PAGES[this.at];
    // Page tabs.
    let x = 10;
    PAGES.forEach((q, i) => {
      const w = textWidth(q.name) + 11, on = i === this.at;
      if (on) p.rect(x, 20, w, 14, q.tint);
      text(p, q.name, x + 6, 24, on ? 0x14101e : TEXT_DIM);
      app.hot(x, 18, w, 18, () => { this.at = i; this.load(); app.audio.ui('move'); });
      x += w;
    });
    if (this.at === CONTROLS) this.controls(p, app); else if (this.at === GLITCH_PAGE) this.glitches(p, app); else this.page(p, pg);
    chrome(p, app, 'HOW TO PLAY', [...okBack(app, this.at === GLITCH_PAGE ? 'DONE' : 'NEXT', 'BACK')], `${this.at + 1} OF ${PAGES.length}`);
  }
  private page(p: Pix, pg: Page): void {
    const px = 10, py = 42, pw = 256, ph = 158, c = (Object.keys(RIVALS) as CharId[]).find((k) => CHARS[k].name === pg.name);
    const s0 = this.demo!.draw();
    if (pg.far) picture(p, s0, 64, 0, pw * 2, ph * 2, px, py, pw, ph); else picture(p, s0, 192, 148, pw, ph, px, py, pw, ph);
    p.rect(px, py + ph, pw, 3, pg.tint);
    const x = 282;
    let y = 46;
    text(p, pg.name, x, y, pg.tint, { scale: 2 }); y += 22;
    if (c) {
      const s = CHARS[c];
      text(p, s.blurb, x, y, TEXT_DIM); y += 20;
      text(p, s.actName, x, y, AMBER); y += 11;
      text(p, `CARRIES ${s.carry} CORE${s.carry > 1 ? 'S' : ''}`, x, y, AMBER); y += 20;
    }
    for (const w of pg.words) y = paragraph(p, w, x, y, 31) + 8;
  }
  private controls(p: Pix, app: App): void {
    const acts: Action[] = ['jump', 'act', 'pin'], what: Record<string, string> = { jump: 'JUMP. HOLD IT TO GO HIGHER', act: "YOUR RIVAL'S SPECIAL MOVE", pin: 'DROP YOUR PIN. SEE NEXT PAGES' };
    const pads = app.hub.pads.find((q) => q), style = pads?.style ?? 'generic', b = app.settings.bindings;
    for (let c = 0; c < 4; c++) {
      const x = 10 + c * 116, cx = x + 56;
      p.rect(x, 44, 112, 134, PANEL_2);
      text(p, c < 3 ? SET_NAMES[c] : 'CONTROLLER', cx, 51, AMBER, { align: 'c' });
      if (c < 3) {
        const k = (a: Action) => app.hub.label({ kind: 'keys', set: c }, a), at = (l: string, kx: number, y: number) => cap(p, l, Math.round(kx - capWidth(l) / 2), y);
        at(k('up'), cx, 66); at(k('left'), cx - 24, 79); at(k('down'), cx, 79); at(k('right'), cx + 24, 79);
      } else { p.disc(cx - 16, 78, 11, 0x3a3654); p.disc(cx - 16, 78, 6, CREAM); p.rect(cx + 12, 67, 7, 21, CREAM); p.rect(cx + 5, 74, 21, 7, CREAM); }
      text(p, 'MOVE', cx, 95, TEXT_DIM, { align: 'c' });
      acts.forEach((a, i) => {
        const l = c < 3 ? app.hub.label({ kind: 'keys', set: c }, a) : padLabel(b.pad[a as 'jump'][0], style), y = 112 + i * 21;
        text(p, ACTION_NAMES[a], x + 8, y + 2, CREAM); cap(p, l, x + 104 - capWidth(l), y);
      });
    }
    figure(p, menuPose('vex', this.t, { run: 1 }), 30, 240, 0xffe9c0);
    acts.forEach((a, i) => { text(p, ACTION_NAMES[a], 66, 192 + i * 15, AMBER); text(p, what[a], 130, 192 + i * 15, CREAM); });
    text(p, 'POINT DOWN ON A THIN PLATFORM TO DROP THROUGH IT', 66, 192 + 45, TEXT_DIM);
  }
  private glitches(p: Pix, app: App): void {
    const show = 14, first = Math.max(0, Math.min(this.g - 7, GLITCHES.length - show)), rh = 13;
    GLITCHES.slice(first, first + show).forEach((g, j) => {
      const i = first + j, y = 42 + j * rh, on = i === this.g;
      if (on) { p.rect(6, y, 142, rh, GLITCH); }
      text(p, g.caption, 11, y + 3, on ? 0x14101e : GLITCH_LIGHT);
      app.hot(6, y, 142, rh, () => { this.g = i; this.load(); app.audio.ui('move'); });
    });
    const below = GLITCHES.length - first - show;
    if (below > 0) text(p, `↓ ${below} MORE`, 11, 42 + show * rh + 3, TEXT_DIM);
    if (first > 0 && below <= 0) text(p, `↑ ${first} MORE`, 11, 42 + show * rh + 3, TEXT_DIM);
    const g = GLITCHES[this.g];
    picture(p, this.demo!.draw(), 0, 0, 640, 316, 152, 42, 320, 158);
    text(p, g.hint, 152, 208, CREAM);
    text(p, 'A NEW GLITCH LANDS EVERY 20 SECONDS, WITH A 3 SECOND', 152, 226, TEXT_DIM); text(p, 'WARNING. LATER ON, THREE CAN PILE UP.', 152, 237, TEXT_DIM);
  }
}
