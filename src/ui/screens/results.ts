import type { Nav } from '../../input/input.ts';
import { CREAM, PLAYER, TEXT_DIM } from '../../render/palette.ts';
import { text } from '../../render/font.ts';
import type { Pix } from '../../render/pix.ts';
import { CHARS } from '../../sim/chars.ts';
import type { Player } from '../../sim/types.ts';
import type { World } from '../../sim/world.ts';
import type { App, Screen } from '../app.ts';
import { AMBER, CAST, CAST_EMPTY, PANEL, W, chrome, figure, menuPose, okBack } from '../widgets.ts';
import { LevelScreen } from './levels.ts';
import type { MatchScreen } from './match.ts';

export function headline(w: World): string {
  const first = w.ranking().filter((r) => r.rank === 1).map((r) => CHARS[r.player.char].name);
  if (first.length === 1) return `${first[0]} WINS`;
  if (first.length === w.players.length) return 'NOBODY WINS';
  return `${first.slice(0, -1).join(', ')} AND ${first[first.length - 1]} TIE`;
}
const ORDINAL = ['1ST', '2ND', '3RD', '4TH'];
const STATS: [string, (p: Player) => number][] = [
  ['GRABBED', (p) => p.stats.grabs], ['HITS', (p) => p.stats.hits], ['STEALS', (p) => p.stats.steals], ['FALLS', (p) => p.stats.falls], ['PINS', (p) => p.stats.pins],
];

export class ResultsScreen implements Screen {
  readonly name = 'results';
  private at = 0;
  private age = 0;
  private items: { label: string; run: () => void }[];
  constructor(readonly match: MatchScreen) {
    const app = match.app;
    this.items = [
      { label: 'REMATCH', run: () => match.rematch() },
      { label: 'NEW PLACE', run: () => app.push(new LevelScreen(match.setup.seats, match.setup.level.id)) },
      { label: 'NEW RIVALS', run: () => { if (app.stack.some((s) => s.name === 'join')) app.backTo('join'); else app.backTo('menu'); } },
      { label: 'MAIN MENU', run: () => app.backTo('menu') },
    ];
  }
  enter(app: App): void { app.audio.playMusic('results'); }
  tick(): void { this.age++; }
  nav(app: App, n: Nav): void {
    // The last frantic presses of the match must not choose for anyone.
    if (this.age < 50) return;
    if (n.kind === 'left' || n.kind === 'right') { this.at = (this.at + (n.kind === 'left' ? 3 : 1)) % 4; app.audio.ui('move'); }
    else if (n.kind === 'ok') { app.audio.ui('ok'); this.items[this.at].run(); }
    else if (n.kind === 'back') { app.audio.ui('back'); app.backTo('menu'); }
  }
  draw(p: Pix, app: App): void {
    const w = this.match.world, rank = w.ranking(), firsts = rank.filter((r) => r.rank === 1), tone = firsts.length === 1 ? CAST[firsts[0].player.char] : CAST_EMPTY;
    p.rect(0, 0, W, 70, tone[0]); p.rect(0, 70, W, 60, tone[1]); p.rect(0, 130, W, 140, tone[2]);
    p.rect(0, 172, W, 98, PANEL);
    text(p, headline(w), 100, 24, CREAM, { scale: headline(w).length > 18 ? 2 : 3, shadow: 0x0c0a14 });
    const cw = 90, x0 = 100;
    STATS.forEach(([label], i) => text(p, label, x0 - 14, 180 + i * 11, TEXT_DIM, { align: 'r' }));
    rank.forEach(({ player: q, rank: r }, i) => {
      const x = x0 + i * (cw + 4), h = [44, 32, 22, 14][r - 1], top = 172 - h, c = PLAYER[q.char];
      const rise = Math.min(1, this.age / (18 + i * 6)), y = Math.round(172 - h * rise);
      const win = r === 1 && this.age > 40, leap = win ? Math.max(0, Math.sin(app.t * 6)) * 5 : 0;
      p.rect(x, y, cw, 172 - y, c); p.rect(x, y, cw, 2, CREAM);
      figure(p, menuPose(q.char, app.t + i, { scale: 1.35, carrying: r === 1 && firsts.length === 1 ? 1 : 0, grounded: leap < 1 }), x + 26, y - leap, 0xfff0cc);
      if (rise < 1) return;
      text(p, String(q.banked), x + cw - 6, top - 24, CREAM, { align: 'r', scale: 3, shadow: 0x0c0a14 });
      text(p, ORDINAL[r - 1], x + 6, top + 4, 0x1a1626); text(p, `${this.match.tags[q.id]} ${CHARS[q.char].name}`, x + cw - 6, top + 4, 0x1a1626, { align: 'r' });
      STATS.forEach(([, f], j) => {
        const v = f(q), best = v > 0 && v === Math.max(...w.players.map(f)) && j < 3;
        text(p, String(v), x + cw / 2, 180 + j * 11, best ? AMBER : CREAM, { align: 'c' });
      });
    });
    chrome(p, app, 'RESULTS', okBack(app, 'CHOOSE', 'MAIN MENU'), `${w.level.name}  CORES BANKED`);
    this.items.forEach((it, i) => {
      const x = 12 + i * 115, on = i === this.at;
      p.rect(x, 236, 111, 14, on ? CREAM : 0x1c1934); if (on) p.rect(x, 236, 3, 14, AMBER);
      text(p, it.label, x + 56, 240, on ? 0x1a1626 : CREAM, { align: 'c' });
      app.hot(x, 236, 111, 14, () => { app.audio.ui('ok'); it.run(); }, () => { this.at = i; });
    });
  }
}
