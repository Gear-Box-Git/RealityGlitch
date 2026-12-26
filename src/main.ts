import { AudioEngine } from './audio/engine.ts';
import { App } from './ui/app.ts';
import { deepLink } from './ui/deeplink.ts';
import { FixedStep } from './ui/loop.ts';
import { Presenter } from './ui/present.ts';
import { MatchScreen } from './ui/screens/match.ts';
import { MenuScreen, TitleScreen } from './ui/screens/title.ts';
import { loadKeyboardLayout } from './input/bindings.ts';
import type { World } from './sim/world.ts';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const screen = new Presenter(canvas);

const app = new App(new AudioEngine());
const link = deepLink(location.search);
const loop = new FixedStep();

app.hub.attach(window);
app.hub.onActivity = () => app.audio.unlock();
void loadKeyboardLayout();
app.push(new TitleScreen());
if (link) { app.push(new MenuScreen()); app.push(new MatchScreen(app, link.setup)); }

const pointer = (e: PointerEvent) => screen.toHud(e.clientX, e.clientY);
addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') app.mouseMove(...pointer(e)); });
addEventListener('pointerdown', (e) => { app.audio.unlock(); if (e.button === 0) app.mouseDown(...pointer(e)); });
addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden) app.hide(); else { loop.reset(); app.show(); } });

addEventListener('blur', () => app.blur());

let stale = true;
addEventListener('resize', () => { stale = true; });
function frame(now: number): void {
  requestAnimationFrame(frame);
  // A test link hurries the match, not the menus.
  loop.speed = app.top.name === 'match' ? link?.speed ?? 1 : 1;
  const n = loop.ticks(now);
  for (let i = 0; i < n; i++) app.tick();
  // Checked every frame because moving between monitors changes the pixel ratio without a resize.
  if (screen.resize()) stale = true;
  // Nothing moves between ticks, so fast displays do not redraw the same picture.
  if (!n && !stale) return;
  stale = false;
  const view = app.stageView();
  screen.show(view, app.draw());
  canvas.style.cursor = app.t - app.mouse.seen > 2.5 || app.mouse.x < 0 ? 'none' : app.overHot ? 'pointer' : 'default';
}
requestAnimationFrame(frame);

/** For automated tests: what is on screen, and the match behind it. */
declare global { interface Window { __game: { readonly screen: string; readonly world: World | null; readonly app: App }; } }
window.__game = {
  get screen() { return app.top.name; },
  get world() { return ([...app.stack].reverse().find((s) => s instanceof MatchScreen) as MatchScreen | undefined)?.world ?? null; },
  app,
};
