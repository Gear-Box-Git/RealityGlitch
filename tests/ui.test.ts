import { describe, expect, it } from 'vitest';
import { ACTIONS, bindKey, bindPad, cleanBindings, defaultBindings, keyLabel, padLabel, padStyle } from '../src/input/bindings.ts';
import { InputHub, type Device } from '../src/input/input.ts';
import { textWidth } from '../src/render/font.ts';
import { GLITCHES } from '../src/sim/glitches.ts';
import { LEVELS } from '../src/sim/levels/index.ts';
import { CHAR_IDS } from '../src/sim/types.ts';
import { World } from '../src/sim/world.ts';
import { deepLink } from '../src/ui/deeplink.ts';
import { captions, clock } from '../src/ui/hud.ts';
import { Lineup } from '../src/ui/lineup.ts';
import { FixedStep, fit } from '../src/ui/loop.ts';
import { headline } from '../src/ui/screens/results.ts';
import { defaultSettings, loadSettings, saveSettings } from '../src/ui/settings.ts';

const keys = (set: number): Device => ({ kind: 'keys', set });
const world = () => new World({ level: LEVELS[0], players: CHAR_IDS.map((char) => ({ char, bot: true })), seed: 1 });

describe('fixed step', () => {
  for (const hz of [24, 30, 60, 75, 120, 144, 240]) it(`runs 60 ticks a second at ${hz} Hz`, () => {
    const f = new FixedStep();
    let n = 0, worst = 0;
    // Displays are never exact: add a little noise.
    for (let i = 0; i <= hz * 10; i++) { const k = f.ticks((i * 1000) / hz + (i % 3) * 0.05); n += k; worst = Math.max(worst, k); }
    expect(Math.abs(n - 600)).toBeLessThanOrEqual(2);
    expect(worst).toBeLessThanOrEqual(Math.ceil(60 / hz) + 1);
  });
  it('gives exactly one tick a frame at a noisy 60 Hz', () => {
    const f = new FixedStep(); f.ticks(0);
    for (let i = 1; i < 600; i++) expect(f.ticks(i * 16.683 + (i % 2) * 0.1)).toBe(1);
  });
  it('does not try to catch up after a stall', () => { const f = new FixedStep(); f.ticks(0); expect(f.ticks(60000)).toBeLessThanOrEqual(15); });
});

describe('picture size', () => {
  it('stays 16:9 inside any window and is whole at 1080p', () => {
    for (const [w, h] of [[1920, 1080], [1366, 768], [1280, 800], [800, 1200], [3440, 1440], [300, 900], [1920, 970]]) {
      const b = fit(w, h);
      expect(b.w).toBeLessThanOrEqual(w); expect(b.h).toBeLessThanOrEqual(h);
      expect(Math.abs(b.w / b.h - 16 / 9)).toBeLessThan(0.01);
    }
    expect(fit(1920, 1080)).toMatchObject({ w: 1920, h: 1080, scale: 4, x: 0, y: 0 });
  });
});

describe('settings', () => {
  it('survives storage that is missing, throws or holds rubbish', () => {
    const bad = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } };
    expect(loadSettings(null, () => false)).toEqual(defaultSettings());
    expect(loadSettings(bad, () => false)).toEqual(defaultSettings());
    expect(() => saveSettings(defaultSettings(), bad)).not.toThrow();
    for (const raw of ['{', '7', '{"master":"loud","bindings":{"keys":[1,2,3]},"botSkill":"god"}']) expect(loadSettings({ getItem: () => raw, setItem: () => {} }, () => false)).toEqual(defaultSettings());
  });
  it('turns reduce flashing on at a first run that asks for less motion, and keeps a later choice', () => {
    let kept: string | null = null;
    const store = { getItem: () => kept, setItem: (_: string, v: string) => { kept = v; } };
    const s = loadSettings(store, () => true);
    expect(s.reduceFlashing).toBe(true);
    s.reduceFlashing = false; s.music = 3; bindKey(s.bindings, 0, 'act', 'KeyR'); saveSettings(s, store);
    expect(loadSettings(store, () => true)).toEqual(s);
  });
});

describe('bindings', () => {
  it('share no key between players and use no modifier', () => {
    const all = defaultBindings().keys.map((k) => new Set(ACTIONS.flatMap((a) => k[a])));
    expect(new Set(all.flatMap((s) => [...s])).size).toBe(all.reduce((n, s) => n + s.size, 0));
    expect(all.flatMap((s) => [...s]).filter((c) => /Shift|Control|Alt|Meta/.test(c))).toEqual([]);
  });
  it('take a key from whoever had it without leaving them empty', () => {
    const b = defaultBindings();
    expect(bindKey(b, 0, 'act', 'KeyO')).toBe(true);
    expect(b.keys[0].act).toEqual(['KeyO']); expect(b.keys[2].act).toEqual(['KeyE']);
    expect(bindKey(b, 0, 'jump', 'KeyA')).toBe(true);
    expect(b.keys[0].left).toEqual(['Space']); expect(b.keys[0].up).toEqual(['KeyW']);
    expect(bindKey(b, 0, 'pin', 'Escape')).toBe(false); expect(bindKey(b, 0, 'pin', 'ControlLeft')).toBe(false);
    bindPad(b, 'jump', 3); expect(b.pad).toMatchObject({ jump: [3], pin: [5] });
    expect(bindPad(b, 'jump', 9)).toBe(false);
    expect(cleanBindings(JSON.parse(JSON.stringify(b)))).toEqual(b);
  });
  it('name the buttons as the pad prints them', () => {
    expect(padLabel(0, padStyle('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c)'))).toBe('✕');
    expect(padLabel(0, padStyle('Xbox 360 Controller (XInput STANDARD GAMEPAD)'))).toBe('A');
    expect(padLabel(0, padStyle('Pro Controller (STANDARD GAMEPAD Vendor: 057e)'))).toBe('B');
    expect(keyLabel('KeyQ')).toBe('Q'); expect(keyLabel('ArrowLeft')).toBe('←');
  });
});

describe('keyboard', () => {
  it('counts a tap shorter than a tick, and mutes a held jump until it is let go', () => {
    const h = new InputHub(), t = new EventTarget();
    h.attach(t as unknown as Window);
    const fire = (type: string, code: string) => t.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code, key: code }));
    fire('keydown', 'Space'); fire('keyup', 'Space');
    expect(h.read(keys(0)).jump).toBe(true); h.endTick(); expect(h.read(keys(0)).jump).toBe(false);
    fire('keydown', 'Space'); fire('keydown', 'KeyD'); h.muteHeld();
    expect(h.read(keys(0))).toMatchObject({ jump: false, x: 1 });
    fire('keyup', 'Space'); fire('keydown', 'Space'); expect(h.read(keys(0)).jump).toBe(true);
    t.dispatchEvent(new Event('blur')); expect(h.read(keys(0))).toMatchObject({ jump: false, x: 0 });
  });
});

describe('seats', () => {
  it('keeps rivals unique and two seats in play through any presses', () => {
    const l = new Lineup();
    let r = 7;
    for (let i = 0; i < 2000; i++) {
      r = (r * 1103515245 + 12345) & 0x7fffffff;
      const a = (r >> 8) % 4, s = (r >> 12) % 4;
      if (a === 0) l.join(keys(s % 3)); else if (a === 1) l.leave(s); else if (a === 2) l.cycle(s, r & 64 ? 1 : -1); else l.cycleEmpty(s, r & 64 ? 1 : -1);
      const c = l.seats.flatMap((q) => (q.type === 'closed' ? [] : [q.char]));
      expect(new Set(c).size).toBe(c.length); expect(c.length).toBeGreaterThanOrEqual(2); expect(c).not.toContain(undefined);
    }
  });
  it('starts with one person and bots once they are ready', () => {
    const l = new Lineup('hard');
    expect(l.allReady).toBe(false); expect(l.join(keys(1))).toBe(0); expect(l.join(keys(1))).toBe(-1);
    const s = l.seats[0]; if (s.type === 'human') s.ready = true;
    expect(l.allReady).toBe(true); expect(l.seats[1]).toMatchObject({ type: 'bot', skill: 'hard' });
  });
});

describe('heads-up display', () => {
  it('says the place, the pin, the glitches or the end', () => {
    const w = world();
    expect(captions(w)).toEqual([{ text: w.level.caption, kind: 'place' }]);
    w.active = GLITCHES.slice(0, 3).map((def) => ({ def, age: 0 }));
    expect(captions(w).map((c) => c.text)).toEqual(GLITCHES.slice(0, 3).map((g) => g.caption).reverse());
    w.dropPin(w.players[0]); expect(captions(w)[0]).toEqual({ text: 'PIN HOLDING', kind: 'pin' });
    w.crashed = true; w.left = 41.4; expect(captions(w)[0].text).toBe('REALITY FAILING 0:42'); expect(captions(w)).toHaveLength(4);
    expect(clock(300)).toBe('5:00'); expect(clock(59.2)).toBe('1:00');
  });
  it('has room for every caption beside four scores', () => {
    for (const s of [...GLITCHES.map((g) => g.caption), ...LEVELS.map((l) => l.caption)]) expect(textWidth(s), s).toBeLessThanOrEqual(480 - 8 - 4 * 70 - 8);
  });
  it('names the winner, or the tie', () => {
    const w = world(), [a, b] = w.players;
    expect(headline(w)).toBe('NOBODY WINS');
    a.banked = b.banked = 3; expect(headline(w)).toBe('VEX AND BRICK TIE');
    b.banked = 4; expect(headline(w)).toBe('BRICK WINS');
  });
});

describe('deep links', () => {
  it('seat people first and bots last', () => {
    expect(deepLink('')).toBeNull();
    const l = deepLink('?play=1&level=yard&chars=vex,brick&bots=2&seed=1&seconds=70&speed=8')!;
    expect(l.speed).toBe(8); expect(l.setup.seconds).toBe(70);
    expect(l.setup.seats.map((s) => [s.char, !!s.dev])).toEqual([['vex', true], ['brick', true], ['zip', false], ['null', false]]);
    expect(deepLink('?play=1&bots=4')!.setup.seats.every((s) => !s.dev)).toBe(true);
    expect(deepLink('?play=1&chars=zip&bots=0&speed=x&level=nope')!.setup.seats).toHaveLength(2);
  });
});
