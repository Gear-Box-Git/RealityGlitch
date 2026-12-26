import type { Nav } from '../../input/input.ts';
import { CREAM, INK } from '../../render/palette.ts';
import { text } from '../../render/font.ts';
import type { Pix } from '../../render/pix.ts';
import { CHAR_IDS } from '../../sim/types.ts';
import type { App, Screen } from '../app.ts';
import { ROOF_Y, titleBackdrop } from '../backdrop.ts';
import { LOGO_W, drawLogo } from '../logo.ts';
import { BAR, H, List, PANEL, W, chrome, figure, menuPose, okBack } from '../widgets.ts';
import { CreditsScreen } from './credits.ts';
import { HowToScreen } from './howto.ts';
import { JoinScreen } from './join.ts';
import { SettingsScreen } from './settings.ts';

/** The rooftop, the lettering and the four rivals. `spread` is where they stand. */
function scene(p: Pix, app: App, xs: number[]): void {
  // Every eleven seconds the sky opens for a while, slowly and without a flash.
  const c = app.t % 11, tear = app.calm ? 0 : Math.max(0, Math.min(1, (c - 6) * 1.6, (10 - c) * 1.6));
  titleBackdrop(p, app.t, tear);
  CHAR_IDS.forEach((id, i) => figure(p, menuPose(id, app.t + i * 1.7, { scale: 2 }), xs[i], ROOF_Y - (id === 'zip' ? 2 : id === 'null' ? 8 : 0), 0xffe0a0));
  // Now and then one slice of the last word slips, and is back before you are sure.
  const slip = app.calm ? 0 : c > 6 && c < 6.3 ? 1 : (c > 3 && c < 3.1) || (c > 9.9 && c < 10) ? 0.5 : 0;
  drawLogo(p, Math.round((W - LOGO_W) / 2), 38, 0x28184c, slip);
}

export class TitleScreen implements Screen {
  readonly name = 'title';
  enter(app: App): void { app.audio.playMusic('title'); }
  nav(app: App, n: Nav): void { if (n.kind === 'ok' || n.kind === 'pause' || n.jump) { app.audio.ui('ok'); app.push(new MenuScreen()); } }
  draw(p: Pix, app: App): void {
    scene(p, app, [132, 204, 288, 358]);
    p.rect(0, 0, W, BAR, INK); p.rect(0, H - 30, W, 30, INK);
    if (app.calm || app.t % 1.4 < 1) text(p, 'PRESS ANY BUTTON', W / 2, H - 22, CREAM, { align: 'c', scale: 2 });
    app.hot(0, 0, W, H, () => app.fake('ok'));
  }
}

export class MenuScreen implements Screen {
  readonly name = 'menu';
  private list = new List([]);
  enter(app: App): void {
    app.audio.playMusic('title');
    const quit = window.desktop?.quit, at = this.list.at;
    this.list = new List([
      { label: 'PLAY', ok: () => app.push(new JoinScreen(app, app.hub.last)) },
      { label: 'HOW TO PLAY', ok: () => app.push(new HowToScreen(app)) },
      { label: 'SETTINGS', ok: () => app.push(new SettingsScreen()) },
      { label: 'CREDITS', ok: () => app.push(new CreditsScreen()) },
      ...(quit ? [{ label: 'QUIT', ok: () => quit() }] : []),
    ]);
    this.list.at = Math.min(at, this.list.rows.length - 1);
  }
  nav(app: App, n: Nav): void { if (n.kind === 'back') { app.audio.ui('back'); app.pop(); } else this.list.nav(app, n.kind === 'pause' ? 'ok' : n.kind); }
  draw(p: Pix, app: App): void {
    scene(p, app, [60, 126, 200, 268]);
    const h = this.list.rows.length * 26 + 16;
    p.rect(306, 90, 162, h, PANEL);
    this.list.draw(p, app, 306, 98, 162, { rowH: 26, scale: 2 });
    chrome(p, app, '', okBack(app, 'CHOOSE', 'TITLE'), '2 TO 4 PLAYERS, OR PLAY BOTS');
  }
}
