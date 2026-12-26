import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../src/audio/engine.ts';
import { compile, parseLead } from '../src/audio/score.ts';
import { SFX } from '../src/audio/sfx.ts';
import { TRACKS, trackFor } from '../src/audio/tracks.ts';
import { SCALES, midi, pitchClass } from '../src/audio/theory.ts';
import { World } from '../src/sim/world.ts';
import { LEVELS } from '../src/sim/levels/index.ts';
import { CHAR_IDS, TICK, type SimEvent } from '../src/sim/types.ts';
import { Bot } from '../src/bots/bot.ts';

const scores = TRACKS.map(compile);

describe('music data', () => {
  it('has a track for every place, the title and the results', () => {
    expect(TRACKS.map((t) => t.id).sort()).toEqual(['harbour', 'market', 'results', 'rooftop', 'title', 'tower', 'warehouse', 'yard']);
    for (const l of LEVELS) expect(trackFor(l.id)).toBeDefined();
    expect(trackFor('somewhere-new')).toBe(trackFor('somewhere-new'));
  });
  it.each(scores.map((s) => [s.def.id, s] as const))('%s stays in key, on the chords, and leads its voices', (_, s) => {
    const d = s.def;
    const key = new Set([...SCALES[d.mode].map((i) => (i + s.root) % 12), ...(d.borrowed ?? '').split(' ').filter(Boolean).map(pitchClass)]);
    for (const n of s.notes) for (const m of n.notes) expect(key.has(m % 12), `${n.voice} ${m} at step ${n.step}`).toBe(true);
    const lead = parseLead(d.lead, d.bar);
    expect(lead.at(-1)!.step).toBeLessThan(s.steps);
    // Long melody notes belong to the harmony under them.
    const under = (step: number) => { const half = d.chords.trim().split(/\s+/); let i = 0; for (let b = 0; b < Math.floor(step / d.bar); b++) i += half[b].split('~').length; return s.chords[i + (half[Math.floor(step / d.bar)].includes('~') && step % d.bar >= d.bar / 2 ? 1 : 0)]; };
    const long = lead.filter((n) => n.len >= 4), sweet = long.filter((n) => under(n.step).tones.has(n.note % 12));
    expect(sweet.length / long.length).toBeGreaterThan(0.9);
    for (let i = 1; i < lead.length; i++) expect(Math.abs(lead[i].note - lead[i - 1].note)).toBeLessThanOrEqual(12);
    for (const n of lead) { expect(n.note).toBeGreaterThanOrEqual(midi('b3')); expect(n.note).toBeLessThanOrEqual(midi('b5')); }
    // No pad voice jumps more than a fourth, loop point included.
    const v = s.voicings.slice(d.introBars ?? 0);
    v.forEach((a, i) => a.forEach((n, k) => expect(Math.abs(n - v[(i + 1) % v.length][k])).toBeLessThanOrEqual(5)));
    for (const n of s.notes) if (n.voice !== 'arp') expect(n.step + n.len).toBeLessThanOrEqual(s.steps);
    expect(new Set(s.notes.map((n) => n.layer))).toEqual(new Set([0, 1, 2, 3]));
  });
  it('rejects bars that do not add up', () => { expect(() => parseLead('a4:8 b4:4 | c5:16', 16)).toThrow(/bar 1/); });
});

/** Just enough WebAudio to count nodes and catch illegal automation. */
class FakeParam {
  value = 0;
  private check(...n: number[]): this { if (!n.every(Number.isFinite)) throw new TypeError('not finite'); return this; }
  setValueAtTime(v: number, t: number) { return this.check(v, t); }
  linearRampToValueAtTime(v: number, t: number) { return this.check(v, t); }
  exponentialRampToValueAtTime(v: number, t: number) { if (!v) throw new RangeError('zero'); return this.check(v, t); }
  setTargetAtTime(v: number, t: number, k: number) { return this.check(v, t, k); }
  setValueCurveAtTime(c: Float32Array, t: number, d: number) { return this.check(...c, t, d); }
  cancelScheduledValues(t: number) { return this.check(t); }
}
let faults: unknown[] = [];
class FakeContext {
  static last: FakeContext;
  sampleRate = 8000; currentTime = 0; state = 'suspended'; destination = {};
  nodes = 0; wired = 0; playing: { end: number; onended: (() => void) | null }[] = [];
  constructor() { FakeContext.last = this; }
  private node(extra: object = {}) {
    this.nodes++;
    let on = 0;
    const params: Record<string, unknown> = {};
    for (const k of ['gain', 'frequency', 'detune', 'Q', 'pan', 'delayTime', 'playbackRate', 'threshold', 'knee', 'ratio', 'attack', 'release']) params[k] = new FakeParam();
    return {
      ...params,
      connect: (d: unknown) => { if (!d) throw new TypeError('no destination'); if (!on++) this.wired++; return d; },
      disconnect: () => { if (on) this.wired--; on = 0; }, ...extra,
    };
  }
  createOscillator() { return this.tracked(); }
  createBufferSource() { return this.tracked(); }
  private tracked() {
    const n: { end: number; onended: (() => void) | null } = Object.assign(this.node(), { end: Infinity, onended: null, start: (t = 0) => { if (!Number.isFinite(t)) throw new TypeError('start'); this.playing.push(n); }, stop: (t: number) => { n.end = t; } });
    return n;
  }
  createGain() { return this.node(); }
  createBiquadFilter() { return this.node(); }
  createStereoPanner() { return this.node(); }
  createConvolver() { return this.node(); }
  createDelay() { return this.node(); }
  createWaveShaper() { return this.node(); }
  createDynamicsCompressor() { return this.node(); }
  createBuffer(_c: number, n: number) { const d = new Float32Array(n); return { getChannelData: () => d }; }
  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  tick(dt: number) {
    this.currentTime += dt;
    const over = this.playing.filter((s) => s.end <= this.currentTime);
    this.playing = this.playing.filter((s) => s.end > this.currentTime);
    for (const s of over) s.onended?.();
  }
}
/** The engine swallows faults by design; tests want to see them. */
const watched = () => {
  const a = new AudioEngine();
  (a as unknown as { guard: (f: () => void) => void }).guard = (f) => { try { f(); } catch (e) { faults.push(e); } };
  return a;
};
const match = (seconds = 300, seed = 4) => new World({ level: LEVELS[0], players: CHAR_IDS.map((char) => ({ char, bot: true })), seed, seconds });

describe('without audio', () => {
  it('does nothing, quietly', () => {
    const a = new AudioEngine(), w = match();
    a.setVolumes({ master: 0.5 }); a.playMusic('yard'); a.unlock(); a.handle(w.drain(), w); a.update(w, TICK); a.ui('ok'); a.suspend(); a.resume(); a.playMusic(null);
    expect(a.voices).toBe(0);
  });
  it('survives a context that cannot be made', () => {
    vi.stubGlobal('AudioContext', class { constructor() { throw new Error('no device'); } });
    const a = new AudioEngine();
    expect(() => { a.unlock(); a.ui('ok'); a.playMusic('yard'); }).not.toThrow();
    vi.unstubAllGlobals();
  });
});

describe('engine', () => {
  beforeEach(() => { faults = []; vi.useFakeTimers(); vi.stubGlobal('AudioContext', FakeContext); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('follows a whole match without faults, runaway voices or leaked nodes', () => {
    const a = watched(), w = match(100), bots = w.players.map((p) => new Bot(p.id));
    a.unlock();
    const ctx = FakeContext.last, base = ctx.wired;
    a.playMusic('yard');
    let most = 0;
    while (!w.over) {
      for (let i = 0; i < 2; i++) w.step(bots.map((b) => b.think(w)));
      ctx.tick(TICK * 2); a.handle(w.drain(), w); a.update(w, TICK * 2); a.pump();
      most = Math.max(most, a.voices);
    }
    expect(faults).toEqual([]);
    expect(most).toBeGreaterThan(8);
    expect(most).toBeLessThan(75);
    a.update(null, 0); a.playMusic(null, 0.2);
    for (let i = 0; i < 200; i++) { ctx.tick(0.05); a.pump(); }
    expect(a.voices).toBe(0);
    expect(ctx.wired).toBe(base);
  });
  it('plays every effect and ignores events it does not know', () => {
    const a = watched(), w = match();
    a.unlock(); w.drain();
    const at = { x: 50, y: 50, p: 1 };
    const all = ['jump', 'land', 'grab', 'bank', 'act', 'hit', 'fall', 'respawn', 'pin', 'splash', 'echo', 'airjump', 'walljump', 'step', 'pinend', 'corespawn', 'islandfall', 'crate'].map((type) => ({ type, ...at, n: 40 }));
    a.handle([...all, { type: 'glitch', id: 'brand-new' }, { type: 'unglitch', id: 'x' }, { type: 'crash' }, { type: 'over' }, { type: 'glitchfx', id: 'bounce', x: 9, y: 9 }, { type: 'islandcrack', x: 9, y: 9 }, { type: 'count', n: 0 }] as unknown as SimEvent[], w);
    expect(a.voices).toBeGreaterThan(18);
    const before = a.voices;
    a.handle([{ type: 'fx', x: 1, y: 1 }, { type: 'moon' }, { type: 'toString' }, { type: 'glitchfx', id: 'nope' }, { type: 'hit', x: NaN, y: 0, p: 99 }] as unknown as unknown as SimEvent[], w);
    expect(a.voices).toBe(before);
    for (const k of ['move', 'ok', 'back', 'start', 'error'] as const) a.ui(k);
    expect(faults).toEqual([]);
    expect(Object.keys(SFX).length).toBeGreaterThan(30);
  });
  it('sleeps while suspended, wakes for menu sounds and resumes', () => {
    const a = watched();
    a.unlock(); a.playMusic('title');
    const ctx = FakeContext.last;
    a.suspend(); vi.advanceTimersByTime(200);
    expect(ctx.state).toBe('suspended');
    a.unlock();
    expect(ctx.state).toBe('suspended');
    a.ui('move');
    expect(ctx.state).toBe('running');
    vi.advanceTimersByTime(1000);
    expect(ctx.state).toBe('suspended');
    a.resume();
    expect(ctx.state).toBe('running');
    expect(faults).toEqual([]);
  });
});
