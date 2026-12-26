// Contact sheets of every rival in every state.
//   node tools/run.mjs tools/cast.ts mode=states|run|act|panel|pigeon|live|sizes out=shots/cast.png scale=3 [char=vex] [bg=4c6a70]
import { CHARS } from '../src/sim/chars.ts';
import { CHAR_IDS, TICK, type CharId } from '../src/sim/types.ts';
import { carryPoint, drawCharacter, drawPigeon, FigureAnimator, menuPose, STATES, type Actor, type FigureState, type Pose } from '../src/render/characters.ts';
import { Pix } from '../src/render/pix.ts';
import { savePng } from './png.ts';

const a = Object.fromEntries(process.argv.slice(2).map((s) => s.split('=') as [string, string]));
const mode = a.mode ?? 'states', chars = (a.char ? a.char.split(',') : CHAR_IDS) as CharId[], bg = parseInt(a.bg ?? '4c6a70', 16), RIM = 0xffeccc;
const cells: Pix[] = [];
let cols = 1;
const cell = (w: number, h: number, ground: number, fill = bg) => { const p = new Pix(w, h); p.clear(fill); if (ground) p.rect(0, ground, w, h, 0x0c0a14); cells.push(p); return p; };
const core = (p: Pix, x: number, y: number) => { p.poly([[x, y - 8], [x + 6, y], [x, y + 8], [x - 6, y]], 0xf2b43a); p.poly([[x, y - 8], [x + 6, y], [x, y + 8]], 0xfff3b0); };
const pose = (c: CharId, s: FigureState, t: number, extra: Partial<Pose> = {}): Pose => ({ ...menuPose(c, s, t), vx: 150, ...extra });

if (mode === 'panel') {
  // The reference's cast panel, for laying the two side by side.
  cols = 4;
  const sky = [[0x542430, 0x8c3438, 0xc85040, 0xdb886c], [0x5c3420, 0x985428, 0xd88838, 0xe5ac67], [0x144038, 0x206450, 0x38a070, 0x7dbc8c], [0x241c50, 0x382c78, 0x5c4cac, 0x9585b3]];
  for (let f = 0; f < Number(a.n ?? 1); f++) for (const c of CHAR_IDS) {
    const k = CHAR_IDS.indexOf(c), p = cell(80, 150, 0, sky[k][0]);
    p.rect(0, 50, 80, 50, sky[k][1]); p.rect(0, 100, 80, 50, sky[k][2]); p.disc(41, 84, 30.5, sky[k][3]); p.rect(0, 139, 80, 11, 0x0c0a14);
    drawCharacter(p, pose(c, c === 'zip' ? 'idle' : 'menuRun', 0.4 + f * 0.09, { scale: 2, stride: 0.1 + f * 0.785, glitched: a.glitched === '1' }), c === 'null' ? 36 : 38, 138 - 44, RIM);
  }
} else if (mode === 'run') {
  cols = 12;
  for (const c of chars) for (let i = 0; i < 12; i++) drawCharacter(cell(92, 96, 90), pose(c, 'run', i / 12, { scale: Number(a.k ?? 2), vx: Number(a.v ?? 180), stride: (i / 12) * Math.PI * 2 }), 50, 90 - 22 * Number(a.k ?? 2), RIM);
} else if (mode === 'act') {
  cols = 10;
  for (const c of chars) for (let i = 0; i < 10; i++) drawCharacter(cell(130, 120, 106), pose(c, 'act', i / 12, { scale: 2, act: i / 5 }), 60, 62, RIM);
} else if (mode === 'pigeon') {
  cols = 6;
  for (const m of ['walk', 'peck', 'fly'] as const) for (let i = 0; i < 6; i++) { const p = cell(130, 90, 84); drawPigeon(p, { x: 52, y: m === 'fly' ? 66 : 84, facing: 1, scale: 4.5, phase: i / 6, mode: m }); drawPigeon(p, { x: 112, y: 84, facing: i % 2 ? 1 : -1, scale: 1, phase: i / 6, mode: m }); }
} else if (mode === 'sizes') {
  cols = 4;
  for (const c of chars) for (const carrying of [0, 1]) for (const [facing, spin] of [[1, 0], [-1, 0]] as const) {
    const p = cell(230, 120, 110);
    [0.5, 1, 1.9].forEach((scale, i) => {
      const q = pose(c, carrying ? 'run' : 'idle', 1, { scale, facing, spin, carrying, stride: 0.5 }), x = [24, 74, 160][i], y = 110 - 22 * scale;
      drawCharacter(p, q, x, y, RIM);
      if (carrying) { const h = carryPoint(q, x, y); core(p, h.x, h.y); }
    });
  }
} else if (mode === 'live') {
  // A scripted bit of play through the animator: run, turn, jump, land, special, hit, gravity flip.
  cols = 12;
  for (const c of chars) {
    const an = new FigureAnimator(c), p: Actor = { char: c, x: 0, y: 0, vx: 0, vy: 0, facing: 1, gdir: 1, grounded: true, wall: 0, wet: false, carrying: 0, actT: 0, actX: 1, actY: 0, stun: 0, scale: 1 };
    const every = Number(a.every ?? 5);
    for (let f = 0; f < Number(a.n ?? 48) * every; f++) {
      if (f < 40) p.vx = Math.min(180, p.vx + 20); else if (f < 70) { p.facing = -1; p.vx = Math.max(-180, p.vx - 26); }
      if (f === 75) { p.vy = -350; p.grounded = false; }
      if (f === 130) { p.actT = CHARS[c].actTime; p.actX = -1; p.actY = 0; if (c === 'null') p.x -= 84; }
      if (p.actT > 0) p.actT -= TICK;
      if (f === 165) { p.stun = 0.5; p.vx = 170; p.vy = -200; p.grounded = false; }
      if (p.stun > 0) p.stun -= TICK; else if (f > 170 && p.grounded) p.vx *= 0.8;
      if (f === 215) { p.gdir = -1; p.grounded = false; }
      p.x += p.vx * TICK;
      if (!p.grounded) { p.vy += 900 * TICK * p.gdir; p.y += p.vy * TICK; if (p.gdir > 0 ? p.y >= 0 : p.y <= -60) { p.y = p.gdir > 0 ? 0 : -60; p.vy = 0; p.grounded = true; } }
      const q = an.update(TICK, p);
      if (f % every === 0) { const b = cell(100, 130, 108); b.rect(0, 0, 100, 2, 0x0c0a14); b.ox = p.x - 50; drawCharacter(b, q, p.x, p.y + 86, RIM); b.ox = 0; }
    }
  }
} else {
  cols = STATES.length;
  const k = Number(a.k ?? 1);
  for (const c of chars) for (const s of STATES) {
    const p = cell(66 * k, 80 * k, 68 * k), q = pose(c, s, Number(a.t ?? 1.1), { scale: k, facing: a.left ? -1 : 1, stride: 0.2, act: s === 'act' ? 0.55 : -1, k: 0.1, vy: s === 'jump' ? -200 : s === 'fall' ? 220 : 0, spin: a.up ? Math.PI : 0 });
    const x = 32 * k, y = (68 - 22) * k;
    if (s === 'swim') q.water = y - 5 * k;
    drawCharacter(p, q, x, y, RIM);
  }
}
savePng(a.out ?? 'shots/cast.png', cells, cols, Number(a.scale ?? 2));
console.log('saved', a.out ?? 'shots/cast.png');
