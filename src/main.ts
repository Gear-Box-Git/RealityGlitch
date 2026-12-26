import { Pix } from './render/pix.ts';
import { Renderer } from './render/renderer.ts';
import { Camera } from './render/camera.ts';
import { drawHud, HUD_H, HUD_W } from './ui/hud.ts';
import { InputHub } from './input/input.ts';
import { Bot } from './bots/bot.ts';
import { AudioEngine } from './audio/engine.ts';
import { World } from './sim/world.ts';
import { LEVELS } from './sim/levels/index.ts';
import { CHAR_IDS, TICK, WORLD_H, WORLD_W } from './sim/types.ts';
import { text } from './render/font.ts';
import { CREAM } from './render/palette.ts';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d', { alpha: false })!;
const surface = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')!; return { c, x, img: x.createImageData(w, h) }; };
const stage = surface(WORLD_W, WORLD_H), over = surface(HUD_W, HUD_H), hud = new Pix(HUD_W, HUD_H);
const input = new InputHub();
input.attach(window);
const audio = new AudioEngine();
for (const e of ['keydown', 'pointerdown', 'touchend']) addEventListener(e, () => audio.unlock());

let world: World, bots: Bot[], renderer: Renderer, camera: Camera;
function start(): void {
  world = new World({ level: LEVELS[0], players: CHAR_IDS.map((char, i) => ({ char, bot: i > 0 })), seed: Date.now() });
  bots = world.players.map((p) => new Bot(p.id));
  renderer = new Renderer(world, { reduceFlashing: false });
  camera = new Camera();
}
start();

function resize(): void {
  const k = Math.min(innerWidth / 16, innerHeight / 9);
  canvas.style.width = `${k * 16}px`; canvas.style.height = `${k * 9}px`;
  canvas.width = Math.round(k * 16 * devicePixelRatio); canvas.height = Math.round(k * 9 * devicePixelRatio);
}
addEventListener('resize', resize); resize();

let last = performance.now(), acc = 0;
function frame(now: number): void {
  acc += Math.min(0.1, (now - last) / 1000); last = now;
  let n = 0;
  while (acc >= TICK) { acc -= TICK; n++; world.step(world.players.map((p) => (p.bot ? bots[p.id].think(world) : input.read({ kind: 'keys', set: 0 })))); }
  if (n) { const dt = n * TICK; const ev = world.drain(); renderer.update(dt, ev); audio.handle(ev, world); audio.update(world, dt); audio.playMusic(world.over ? 'results' : world.level.id); camera.update(world, dt); }
  if (world.over && input.key('Enter')) start();
  stage.img.data.set(renderer.draw().bytes); stage.x.putImageData(stage.img, 0, 0);
  hud.erase(); drawHud(hud, world);
  if (world.over) text(hud, 'ENTER TO PLAY AGAIN', HUD_W / 2, 120, CREAM, { align: 'c', scale: 2 });
  over.img.data.set(hud.bytes); over.x.putImageData(over.img, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const v = camera.view(now / 1000, false), bar = (canvas.height - (canvas.width * WORLD_H) / WORLD_W) / 2;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(stage.c, v.x, v.y, v.w, v.h, 0, bar, canvas.width, canvas.height - bar * 2);
  ctx.drawImage(over.c, 0, 0, canvas.width, canvas.height);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
