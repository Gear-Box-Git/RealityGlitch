import { INSTRUMENTS, WET } from './instruments.ts';
import { compile, LAYERS, type Note, type Score, type TrackDef } from './score.ts';
import { Patch, impulse, type Ctx } from './voice.ts';

const MAX_VOICES = 44;
/** The last minute: this much faster, and up a whole tone from the next bar. */
export const URGENT_TEMPO = 1.16;
const URGENT_KEY = 2;
const LINE = 0.014; // resting delay, room for the pitch wobble either way

export interface Mood {
  /** Glitches in force. */
  stack: number;
  /** A Pin is open somewhere: the picture is clear for a moment. */
  clear: boolean;
  urgent: boolean;
  reduce: boolean;
}
export const CALM: Mood = { stack: 0, clear: false, urgent: false, reduce: false };
export const layerLevels = (m: Mood): number[] => [m.stack || m.urgent ? 1 : 0.86, m.stack > 0 || m.urgent ? 1 : 0, m.stack > 2 ? 1 : m.stack > 1 ? 0.8 : m.urgent ? 0.6 : 0, m.urgent ? 1 : 0];

/** One track being played by a lookahead scheduler. */
class Deck {
  readonly score: Score;
  readonly out: GainNode;
  private readonly dry: GainNode[] = [];
  private readonly wet: GainNode[] = [];
  private readonly live = new Set<Patch>();
  private levels: number[] = [];
  private step = 0;
  private next: number;
  private shift = 0;
  private urgent = false;
  constructor(private readonly ctx: Ctx, readonly def: TrackDef, dry: AudioNode, private readonly hall: GainNode, start: number, fade: number, mood: Mood) {
    this.score = compile(def);
    this.next = start;
    this.out = ctx.createGain();
    this.out.gain.setValueAtTime(0, start);
    this.out.gain.linearRampToValueAtTime(def.gain, start + Math.max(0.01, fade));
    this.out.connect(dry);
    this.wetOut = ctx.createGain();
    this.wetOut.gain.setValueAtTime(0, start);
    this.wetOut.gain.linearRampToValueAtTime(def.gain, start + Math.max(0.01, fade));
    this.wetOut.connect(this.hall);
    this.urgent = mood.urgent; this.shift = mood.urgent ? URGENT_KEY : 0;
    this.levels = layerLevels(mood);
    for (let i = 0; i < LAYERS; i++) {
      for (const [list, to] of [[this.dry, this.out], [this.wet, this.wetOut]] as const) {
        const g = ctx.createGain(); g.gain.value = this.levels[i]; g.connect(to); list.push(g);
      }
    }
  }
  private readonly wetOut: GainNode;
  get root(): number { return (this.score.root + this.shift) % 12; }
  get voices(): number { return this.live.size; }
  get stepTime(): number { return 15 / (this.def.bpm * (this.urgent ? URGENT_TEMPO : 1)); }
  /** The first beat at or after t. */
  beatAfter(t: number): number {
    const beat = this.stepTime * 4, anchor = this.next + ((4 - (this.step % 4)) % 4) * this.stepTime;
    return anchor + Math.ceil((t - anchor) / beat - 1e-6) * beat;
  }
  setMood(m: Mood, now: number): void {
    this.urgent = m.urgent;
    layerLevels(m).forEach((v, i) => {
      if (v === this.levels[i]) return;
      this.levels[i] = v;
      for (const g of [this.dry[i], this.wet[i]]) g.gain.setTargetAtTime(v, now, v ? 0.12 : 0.5);
    });
  }
  advance(now: number, until: number): void {
    // After a stall (hidden tab, long frame) carry on from here rather than catching up.
    if (this.next < now - 0.02) this.next = now + 0.03;
    while (this.next < until) {
      if (this.step % this.def.bar === 0) this.shift = this.urgent ? URGENT_KEY : 0;
      const late = this.step % 2 ? this.def.swing * this.stepTime : 0;
      for (const n of this.score.at[this.step]) this.play(n, this.next + late);
      this.next += this.stepTime;
      if (++this.step >= this.score.steps) this.step = this.score.loopFrom;
    }
  }
  private play(n: Note, t: number): void {
    if (!this.levels[n.layer] || this.live.size >= MAX_VOICES) return;
    const p = new Patch(this.ctx, this.dry[n.layer], t, (q) => this.live.delete(q));
    this.live.add(p);
    // The send shares the voice's own output, so it needs no separate clean-up path.
    const send = p.gain(WET[n.voice], this.wet[n.layer]);
    p.out.connect(send);
    INSTRUMENTS[n.voice](p, n.notes.map((m) => m + this.shift), n.len * this.stepTime, n.vel, this.def.bright);
  }
  stop(now: number, fade: number): void {
    for (const g of [this.out, this.wetOut]) {
      // Hold where a fade-in had got to; dropping it would click.
      if (g.gain.cancelAndHoldAtTime) g.gain.cancelAndHoldAtTime(now); else g.gain.cancelScheduledValues(now);
      g.gain.setTargetAtTime(0, now, fade / 4);
    }
    for (const p of this.live) p.kill(now + fade, 0.05);
  }
  dispose(): void { for (const g of [this.out, this.wetOut, ...this.dry, ...this.wet]) g.disconnect(); }
}

/** Track playback plus the "tape" everything runs through: wobble, stutter, stop and filter. */
export class Music {
  private deck: Deck | null = null;
  private dying: { deck: Deck; at: number }[] = [];
  private mood: Mood = CALM;
  private readonly dry: GainNode;
  private readonly hall: GainNode;
  private readonly line: DelayNode;
  private readonly gate: GainNode;
  private readonly soft: BiquadFilterNode;
  private readonly tone: BiquadFilterNode;
  private readonly wobble: GainNode;
  private readonly sway: GainNode;
  private busyUntil = 0;

  constructor(private readonly ctx: Ctx, dest: AudioNode) {
    const g = (v: number) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    this.dry = g(1); this.hall = g(1);
    const room = ctx.createConvolver(), warm = ctx.createBiquadFilter();
    room.buffer = impulse(ctx, 2.6, 0.5);
    warm.type = 'highpass'; warm.frequency.value = 160;
    this.line = ctx.createDelay(1.5); this.line.delayTime.value = LINE;
    this.gate = g(1);
    this.soft = ctx.createBiquadFilter(); this.soft.type = 'lowpass'; this.soft.frequency.value = 20000; this.soft.Q.value = 0.2;
    this.tone = ctx.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 11000; this.tone.Q.value = 0.5;
    this.dry.connect(this.line);
    this.hall.connect(warm).connect(room).connect(this.line);
    this.line.connect(this.gate).connect(this.soft).connect(this.tone).connect(dest);
    this.wobble = g(0); this.sway = g(0);
    for (const [f, depth, to] of [[0.62, this.wobble, this.line.delayTime], [0.19, this.sway, this.tone.detune]] as const) {
      const o = ctx.createOscillator(); o.frequency.value = f; o.connect(depth).connect(to); o.start();
    }
  }
  get root(): number { return this.deck?.root ?? 2; }
  get voices(): number { return (this.deck?.voices ?? 0) + this.dying.reduce((n, d) => n + d.deck.voices, 0); }

  play(def: TrackDef | null, now: number, fade: number): void {
    // The match-over chord rings in the old key; let it go before the fanfare.
    const wait = this.deck && def?.introBars ? 1.5 : 0.06;
    if (this.deck) { this.deck.stop(now, fade); this.dying.push({ deck: this.deck, at: now + fade + 0.2 }); }
    this.deck = def ? new Deck(this.ctx, def, this.dry, this.hall, now + wait, Math.min(fade, 0.6), this.mood) : null;
  }
  setMood(m: Mood, now: number): void {
    const o = this.mood;
    if (m.stack === o.stack && m.clear === o.clear && m.urgent === o.urgent && m.reduce === o.reduce) return;
    this.mood = m;
    this.deck?.setMood(m, now);
    const n = Math.min(3, m.stack), off = m.clear || !n, calm = m.reduce ? 0.4 : 1;
    // 1 ms of wobble at 0.62 Hz bends the pitch by about 7 cents.
    this.wobble.gain.setTargetAtTime(off ? 0 : [0, 1.5, 2.2, 3][n] * 1e-3 * calm, now, off ? 0.12 : 0.6);
    this.sway.gain.setTargetAtTime(off ? 0 : [0, 350, 480, 600][n] * calm, now, off ? 0.12 : 0.6);
    this.tone.frequency.setTargetAtTime(m.clear ? 18000 : [11000, 7200, 6000, 5000][n], now, off ? 0.09 : 0.4);
  }
  /** A glitch lands: the tape stops dead or sticks, then catches the next beat. */
  jolt(kind: 'stop' | 'stutter', now: number): void {
    if (!this.deck || now < this.busyUntil) return;
    const t = now + 0.01, gate = this.gate.gain, line = this.line.delayTime;
    if (this.mood.reduce) {
      const f = this.soft.frequency;
      f.setValueAtTime(20000, t); f.exponentialRampToValueAtTime(700, t + 0.18); f.exponentialRampToValueAtTime(20000, t + 0.9);
      this.busyUntil = t + 1;
      return;
    }
    if (kind === 'stop') {
      const T = 0.6, back = Math.max(t + T + 0.06, Math.min(t + T + 0.45, this.deck.beatAfter(t + T + 0.06)));
      // Delay growing as u^2 slows playback evenly from full speed to a standstill.
      const curve = new Float32Array(64);
      for (let i = 0; i < 64; i++) curve[i] = LINE + (T / 2) * (i / 63) ** 2;
      line.setValueCurveAtTime(curve, t, T);
      gate.setValueAtTime(1, t + T * 0.55); gate.linearRampToValueAtTime(0, t + T);
      line.setValueAtTime(LINE, back - 0.02);
      gate.setValueAtTime(0, back - 0.008); gate.linearRampToValueAtTime(1, back);
      this.busyUntil = back + 0.05;
    } else {
      // The last sixteenth, again and again, in shrinking pieces.
      const s = this.deck.stepTime, cuts = [1, 1, 1, 0.5, 0.5, 0.5, 0.5];
      let at = t, d = 0;
      const cut = (when: number, delay: number) => {
        gate.setValueAtTime(1, when - 0.005); gate.linearRampToValueAtTime(0, when - 0.001);
        line.setValueAtTime(delay, when);
        gate.setValueAtTime(0, when + 0.001); gate.linearRampToValueAtTime(1, when + 0.006);
      };
      for (const c of cuts) { d += c * s; cut(at, LINE + d); at += c * s; }
      cut(at, LINE);
      this.busyUntil = at + 0.05;
    }
  }
  advance(now: number, until: number): void {
    this.deck?.advance(now, until);
    if (this.dying.length && now > this.dying[0].at && !this.dying[0].deck.voices) this.dying.shift()!.deck.dispose();
  }
}
