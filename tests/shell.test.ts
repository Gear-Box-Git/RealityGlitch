import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { defaultBindings, ACTIONS } from '../src/input/bindings.ts';
import type { Nav, NavKind } from '../src/input/input.ts';
import { textWidth } from '../src/render/font.ts';
import { GLITCHES } from '../src/sim/glitches.ts';
import { LEVELS } from '../src/sim/levels/index.ts';
import { TICK } from '../src/sim/types.ts';
import type { World } from '../src/sim/world.ts';
import { App } from '../src/ui/app.ts';
import { SILENT } from '../src/ui/audio.ts';
import { deepLink } from '../src/ui/deeplink.ts';
import { Demo } from '../src/ui/demo.ts';
import { PAGES } from '../src/ui/screens/howto.ts';
import { JoinScreen } from '../src/ui/screens/join.ts';
import { short } from '../src/ui/screens/levels.ts';
import { MatchScreen } from '../src/ui/screens/match.ts';
import { ControlsScreen } from '../src/ui/screens/settings.ts';
import { MenuScreen, TitleScreen } from '../src/ui/screens/title.ts';

vi.stubGlobal('window', {});
const press = (kind: NavKind): Nav => ({ kind, dev: { kind: 'keys', set: 0 }, jump: false, repeat: false });
const start = (audio = SILENT) => { const a = new App(audio); a.push(new TitleScreen()); a.push(new MenuScreen()); return a; };
const click = (a: App, x: number, y: number) => { a.draw(); a.mouseMove(x, y); a.draw(); a.mouseDown(x, y); };

describe('getting in', () => {
  it('starts from any key at all', () => {
    const a = new App(); a.push(new TitleScreen());
    a.hub.press('KeyF'); a.tick();
    expect(a.top.name).toBe('menu');
  });
  it('seats people with the mouse alone, where they click, and lets them out again', () => {
    const a = start(), j = new JoinScreen(a, null); a.push(j);
    click(a, 300, 100); expect(j.line.seats[2]).toMatchObject({ type: 'human', dev: { kind: 'keys', set: 0 } });
    click(a, 60, 100); expect(j.line.seats[0]).toMatchObject({ type: 'human', dev: { kind: 'keys', set: 1 } });
    click(a, 180, 227); expect(j.line.seats[1]).toMatchObject({ type: 'bot', skill: 'hard' });
    click(a, 107, 41); expect(j.line.seats[0].type).toBe('bot');
    click(a, 300, 227); click(a, 240, 55); expect(a.top.name).toBe('levels');
  });
  it('puts people first, so tags, markers and scores agree', () => {
    const a = start(), j = new JoinScreen(a, null); a.push(j);
    click(a, 300, 100); click(a, 420, 100); click(a, 300, 227); click(a, 420, 227); click(a, 240, 55);
    a.top.nav(a, press('ok'));
    const m = a.top as MatchScreen;
    expect(m.tags).toEqual(['P1', 'P2', 'BOT', 'BOT']); expect(m.world.players.map((p) => p.char).slice(0, 2)).toEqual(['zip', 'null']);
  });
  it('names every place by a word that tells it apart and fits', () => { const n = LEVELS.map((l) => short(l.name)); expect(n).toContain('HARBOUR'); for (const s of n) expect(textWidth(s), s).toBeLessThanOrEqual(62); });
});

describe('changing a key', () => {
  it('can be called off with a controller or a click', () => {
    const a = start(); a.push(new ControlsScreen());
    a.top.nav(a, press('ok')); expect(a.hub.capture).not.toBeNull();
    a.hub.capture!({ button: 1 }); expect(a.hub.capture).toBeNull();
    a.top.nav(a, press('ok')); a.mouseDown(5, 5); expect(a.hub.capture).toBeNull();
    expect(a.settings.bindings).toEqual(defaultBindings());
  });
});

describe('sound follows the screens', () => {
  it('stops on pause, stays stopped through settings and tab switches, and leaves nothing behind', () => {
    const log: string[] = [], a = start({ ...SILENT, suspend: () => log.push('off'), resume: () => log.push('on'), update: (w) => { if (!w) log.push('clear'); } });
    const m = new MatchScreen(a, deepLink('?play=1')!.setup); a.push(m); log.length = 0;
    m.pause(); expect(log).toEqual(['off']);
    a.show(); expect(log).toEqual(['off']);
    a.pop(); expect(log).toEqual(['off', 'on']);
    m.pause(); a.backTo('menu'); expect(log.slice(2)).toEqual(['off', 'on', 'clear']);
  });
  it('pauses when another window takes the keyboard, unless only bots are playing', () => {
    const a = start(); a.push(new MatchScreen(a, deepLink('?play=1&bots=4')!.setup)); a.blur(); expect(a.top.name).toBe('match');
    a.replace(new MatchScreen(a, deepLink('?play=1')!.setup)); a.blur(); expect(a.top.name).toBe('pause');
  });
});

it('keeps the glitch banner off a rival on the ceiling', () => {
  const a = start(), m = new MatchScreen(a, deepLink('?play=1&bots=4')!.setup), w = m.world; a.push(m);
  a.settings.reduceFlashing = true; while (a.t < 0.3) a.tick();
  w.countdown = 0; w.time = 5; w.players.forEach((p) => Object.assign(p, { x: 320, y: 30, gdir: -1 }));
  Object.assign(w, { warning: GLITCHES[0], warnT: 2 });
  m.stage(a, true);
  const p = a.draw(), row = (y: number) => p.data[y * 480 + 240] >>> 24;
  expect(row(40)).toBe(0); expect(row(80)).toBe(255);
});

describe('how to play shows what it says', () => {
  const run = (name: string, look: (w: World) => void) => { const s = PAGES.find((q) => q.name === name)!.script!, d = new Demo(LEVELS[0], s, true); for (let t = 0; t < s.seconds - 0.1; t += TICK) { d.tick(); look(d.world); } return d.world; };
  it('both rivals bank', () => { const w = run('SAVE POINT', () => {}); expect(w.players.map((p) => p.banked)).toEqual([1, 3]); });
  it('the Pin keeps one rival down while the other falls up', () => { let up = 0, held = true; run('THE PIN', (w) => { if (w.active.length) { up = Math.max(up, 270 - w.players[1].y); held &&= w.players[0].gdir === 1; } }); expect(held).toBe(true); expect(up).toBeGreaterThan(60); });
  it('the dash knocks a core loose', () => expect(run('VEX', () => {}).players[0].stats.hits).toBeGreaterThan(0));
  it('the punch throws a crate and hits a rival', () => { let thrown = false; const w = run('BRICK', (q) => { thrown ||= q.crates[0]?.thrownBy === 0; }); expect(thrown).toBe(true); expect(w.players[0].stats.hits).toBeGreaterThan(0); });
  it('the flip goes higher than two jumps', () => { let y = 999; run('ZIP', (w) => { y = Math.min(y, w.players[0].y); }); expect(y).toBeLessThan(110); });
  it('the blink steals', () => expect(run('NULL', () => {}).players[0].stats.steals).toBeGreaterThan(0));
});

describe('the built page and the desktop shell', () => {
  let html = '';
  beforeAll(() => { execFileSync(process.execPath, ['build.mjs']); html = readFileSync('dist/index.html', 'utf8'); });
  it('may run its own script and nothing else', () => {
    const csp = /Content-Security-Policy" content="([^"]+)"/.exec(html)![1], js = /<script>([^]*)<\/script>/.exec(html)![1];
    expect(csp).toContain("default-src 'none'"); expect(csp).not.toMatch(/unsafe|https?:|\*/);
    expect(csp).toContain(createHash('sha256').update(js).digest('base64'));
  });
  it('locks the window down', () => {
    const main = readFileSync('desktop/main.cjs', 'utf8');
    for (const s of ['contextIsolation: true', 'nodeIntegration: false', 'sandbox: true', 'onBeforeRequest', "action: 'deny'"]) expect(main).toContain(s);
    expect(main).not.toMatch(/autoUpdater|openExternal|https:\/\//);
  });
});

describe('README', () => {
  const readme = readFileSync('README.md', 'utf8');
  it('lists every glitch with the words the game uses', () => {
    const rows = [...readme.matchAll(/^\| \*\*(.+?)\*\* \| (.+?) \|$/gm)].map((m) => [m[1].toUpperCase(), m[2].toUpperCase()]);
    expect(rows).toEqual(GLITCHES.map((g) => [g.caption, g.hint]));
  });
  it('lists the real default keys', () => {
    const say = (c: string) => ({ ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Slash: '/', Period: '.' })[c] ?? c.replace(/^Key/, '');
    defaultBindings().keys.forEach((k, i) => { const col = readme.split('\n').filter((l) => /^\| (Move|Jump|Special|Pin) /.test(l)).map((l) => l.split('|')[i + 2]).join(' '); for (const a of ACTIONS) expect(col, a).toContain(`\`${say(k[a][0])}\``); });
  });
});

describe('desktop shell', () => {
  it('knows its own page however the path is spelled, and nothing else', async () => {
    const { samePage } = (await import('../desktop/page.cjs' as string)) as { samePage(url: string, page: string): boolean };
    const page = '/tmp/RUNNER~1/my games/index.html';
    expect(samePage('file:///tmp/RUNNER~1/my%20games/index.html?play=1', page)).toBe(true);
    expect(samePage('file:///tmp/RUNNER%7E1/my%20games/index.html', page)).toBe(true);
    expect(samePage('file:///tmp/other.html', page)).toBe(false);
    expect(samePage('https://example.com/index.html', page)).toBe(false);
  });
});
