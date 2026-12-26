import type { Nav } from '../../input/input.ts';
import { CREAM, TEXT_DIM } from '../../render/palette.ts';
import { text } from '../../render/font.ts';
import type { Pix } from '../../render/pix.ts';
import type { App, Screen } from '../app.ts';
import { LOGO_W, drawLogo } from '../logo.ts';
import { AMBER, H, PANEL, W, chrome, okBack } from '../widgets.ts';

declare const __VERSION__: string;
const PARTS: [string, string[]][] = [
  ['THE GAME', ['MADE BY THE REALITY GLITCH CONTRIBUTORS', 'RELEASED UNDER THE MIT LICENCE']],
  ['PICTURES, LETTERING, MUSIC AND SOUND', ['ALL ORIGINAL, DRAWN AND PLAYED BY THE GAME ITSELF', 'NO OUTSIDE ART, FONTS OR SAMPLES']],
  ['WINDOWS APP', ['ELECTRON, MIT LICENCE. IT INCLUDES CHROMIUM AND', 'NODE.JS, WHOSE LICENCES COME WITH THE APP']],
  ['BUILT WITH', ['TYPESCRIPT, APACHE 2.0    ESBUILD, MIT    VITEST, MIT']],
];
export class CreditsScreen implements Screen {
  readonly name = 'credits';
  nav(app: App, n: Nav): void { if (n.kind === 'back' || n.kind === 'ok' || n.kind === 'pause') { app.audio.ui('back'); app.pop(); } }
  draw(p: Pix, app: App): void {
    p.rect(0, 0, W, H, PANEL);
    drawLogo(p, Math.round((W - LOGO_W) / 2), 30, 0x2c2454);
    let y = 82;
    for (const [head, lines] of PARTS) {
      text(p, head, 48, y, AMBER); y += 12;
      for (const l of lines) { text(p, l, 48, y, CREAM); y += 11; }
      y += 8;
    }
    text(p, 'THANK YOU FOR PLAYING', 48, y, TEXT_DIM);
    chrome(p, app, 'CREDITS', okBack(app, null, 'BACK'), `VERSION ${__VERSION__}`);
  }
}
