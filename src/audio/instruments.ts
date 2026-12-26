import { Patch, decay, hold, sweep } from './voice.ts';
import { hz } from './theory.ts';
import type { Voice } from './score.ts';

/** How much of each voice goes to the hall. */
export const WET: Record<Voice, number> = {
  pad: 0.35, bass: 0.04, arp: 0.5, strings: 0.6, stab: 0.2, riser: 0.4, warm: 0.42, flute: 0.6, mallet: 0.34, brass: 0.34,
  kick: 0.03, snare: 0.3, brush: 0.14, hat: 0.06, shaker: 0.08, tom: 0.3, clank: 0.45, rim: 0.3,
};
/** p, notes (midi), seconds held, velocity 0..1, pad brightness 0..1. */
type Play = (p: Patch, n: number[], len: number, vel: number, bright: number) => void;

/** Vibrato that arrives late, like a player settling on the note. */
function vibrato(p: Patch, target: AudioParam, len: number, cents: number): void {
  if (len < 0.35) return;
  const g = p.gain(0, target);
  g.gain.setValueAtTime(0, p.t + 0.22);
  g.gain.linearRampToValueAtTime(cents, p.t + 0.55);
  p.osc('sine', 5.1, g, len + 0.4);
}

export const INSTRUMENTS: Record<Voice, Play> = {
  pad(p, notes, len, vel, bright) {
    const total = len + 1.5, top = 850 + bright * 1300;
    const lp = p.filter('lowpass', 300, 0.6), env = p.gain(0, lp);
    sweep(lp.frequency, p.t, [[0, 320 + bright * 200], [Math.min(1.6, len * 0.6), top], [len + 1.4, 300]]);
    hold(env.gain, p.t, 0.052 * vel, Math.min(0.45, len * 0.3), len, 1.3);
    const l = p.pan(-0.55, env), r = p.pan(0.55, env);
    for (const n of notes) { p.osc('sawtooth', hz(n), l, total, -7); p.osc('sawtooth', hz(n), r, total, 6); }
    p.osc('triangle', hz(notes[0] - 12), p.gain(0.4, env), total);
  },
  strings(p, notes, len, vel) {
    const total = len + 1.1, lp = p.filter('lowpass', 3000, 0.3), env = p.gain(0, lp);
    hold(env.gain, p.t, 0.034 * vel, Math.min(0.8, len * 0.45), len, 0.9);
    notes.forEach((n, i) => {
      const s = p.pan(i ? -0.4 : 0.4, env), o = p.osc('sawtooth', hz(n), s, total, 5);
      p.osc('sawtooth', hz(n), s, total, -6);
      vibrato(p, o.detune, len, 7);
    });
  },
  bass(p, [n], len, vel) {
    const d = Math.min(1.4, 0.35 + len * 0.8), f = hz(n), lp = p.filter('lowpass', 900, 1.6), g = p.gain(0, lp), sub = p.gain();
    sweep(lp.frequency, p.t, [[0, 1150 * (0.6 + vel * 0.4)], [0.16, 420], [d, 160]]);
    decay(g.gain, p.t, 0.25 * vel, d, 0.004);
    decay(sub.gain, p.t, 0.17 * vel, d, 0.008);
    p.osc('sawtooth', f, g, d + 0.02); p.osc('triangle', f, g, d + 0.02, 4); p.osc('sine', f, sub, d + 0.02);
  },
  arp(p, [n], _len, vel) {
    const f = hz(n), s = p.pan(((n * 7) % 11) / 11 - 0.45), g = p.gain(0, s), h = p.gain(0, s);
    decay(g.gain, p.t, 0.105 * vel, 0.6); decay(h.gain, p.t, 0.038 * vel, 0.16);
    p.osc('triangle', f, g, 0.62); p.osc('sine', f * 3.01, h, 0.18);
  },
  warm(p, [n], len, vel) {
    const f = hz(n), total = len + 0.45, lp = p.filter('lowpass', 1500, 0.9), env = p.gain(0, lp);
    sweep(lp.frequency, p.t, [[0, 900], [0.09, 2300], [0.5, 1500], [total, 700]]);
    hold(env.gain, p.t, 0.105 * vel, 0.03, len * 0.92, 0.35);
    const a = p.osc('sawtooth', f, env, total, -5), b = p.osc('square', f, p.gain(0.6, env), total, 5);
    vibrato(p, a.detune, len, 11); vibrato(p, b.detune, len, 9);
  },
  flute(p, [n], len, vel) {
    const f = hz(n), total = len + 0.4, env = p.gain(), h = p.gain(0.24, env);
    hold(env.gain, p.t, 0.145 * vel, 0.07, len * 0.94, 0.3);
    const a = p.osc('triangle', f, env, total);
    p.osc('sine', f * 2, h, total, 3);
    const air = p.gain(), bp = p.filter('bandpass', f * 2, 2.5, air);
    decay(air.gain, p.t, 0.05 * vel, 0.22, 0.02);
    p.noise(bp, 0.26);
    vibrato(p, a.detune, len, 14);
  },
  mallet(p, [n], len, vel) {
    const f = hz(n), d = 0.55 + len * 0.6, g = p.gain(), body = p.gain(), tap = p.gain();
    decay(g.gain, p.t, 0.26 * vel, d); decay(body.gain, p.t, 0.1 * vel, 0.3); decay(tap.gain, p.t, 0.08 * vel, 0.07);
    p.osc('triangle', f, g, d + 0.01); p.osc('sine', f * 2, body, 0.32, 6); p.osc('sine', f * 3.93, tap, 0.09);
  },
  brass(p, [n], len, vel) {
    const f = hz(n), total = len + 0.4, lp = p.filter('lowpass', 900, 0.8), env = p.gain(0, lp);
    sweep(lp.frequency, p.t, [[0, 500], [0.11, 1900], [0.4, 1250], [total, 420]]);
    hold(env.gain, p.t, 0.09 * vel, 0.045, len * 0.9, 0.3);
    const a = p.osc('sawtooth', f, env, total, -8);
    p.osc('sawtooth', f, env, total, 8); p.osc('sawtooth', f / 2, p.gain(0.5, env), total);
    vibrato(p, a.detune, len, 8);
  },
  stab(p, notes, _len, vel) {
    const lp = p.filter('lowpass', 900, 1.2), env = p.gain(0, lp);
    sweep(lp.frequency, p.t, [[0, 1500], [0.2, 350]]);
    decay(env.gain, p.t, 0.05 * vel, 0.24, 0.005);
    for (const n of notes) { p.osc('sawtooth', hz(n), env, 0.26, -9); p.osc('sawtooth', hz(n), env, 0.26, 9); }
  },
  riser(p, _n, len) {
    const g = p.gain(), bp = p.filter('bandpass', 300, 1.4, g);
    sweep(bp.frequency, p.t, [[0, 250], [len, 2400]]);
    g.gain.setValueAtTime(0, p.t); g.gain.linearRampToValueAtTime(0.055, p.t + len * 0.96); g.gain.linearRampToValueAtTime(0, p.t + len);
    p.noise(bp, len + 0.01);
  },
  kick(p, _n, _l, vel) {
    const g = p.gain(), o = p.osc('sine', 50, g, 0.34), k = p.gain(), lp = p.filter('lowpass', 1400, 0.7, k);
    sweep(o.frequency, p.t, [[0, 135], [0.045, 62], [0.3, 43]]);
    decay(g.gain, p.t, 0.52 * vel, 0.3); decay(k.gain, p.t, 0.08 * vel, 0.02, 0.001);
    p.noise(lp, 0.03);
  },
  snare(p, _n, _l, vel) {
    // Gated: the room stays loud, then shuts.
    const g = p.gain(), bp = p.filter('bandpass', 1900, 0.5, g), body = p.gain(), o = p.osc('triangle', 185, body, 0.14);
    g.gain.setValueAtTime(0, p.t); g.gain.linearRampToValueAtTime(0.3 * vel, p.t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.12 * vel, p.t + 0.05); g.gain.setValueAtTime(0.12 * vel, p.t + 0.15); g.gain.linearRampToValueAtTime(0, p.t + 0.19);
    p.noise(bp, 0.2);
    sweep(o.frequency, p.t, [[0, 240], [0.1, 160]]);
    decay(body.gain, p.t, 0.24 * vel, 0.12);
  },
  brush(p, _n, _l, vel) {
    const g = p.gain(), bp = p.filter('bandpass', 2600, 0.5, g);
    decay(g.gain, p.t, 0.13 * vel, 0.17, 0.022);
    p.noise(bp, 0.2);
  },
  hat(p, _n, _l, vel) {
    const g = p.gain(), lp = p.filter('lowpass', 9500, 0.3, g), hp = p.filter('highpass', 6000, 0.6, lp);
    decay(g.gain, p.t, 0.2 * vel, 0.055, 0.0015);
    p.noise(hp, 0.07);
  },
  shaker(p, _n, _l, vel) {
    const g = p.gain(), bp = p.filter('bandpass', 5200, 0.9, g);
    decay(g.gain, p.t, 0.13 * vel, 0.065, 0.014);
    p.noise(bp, 0.09);
  },
  tom(p, _n, _l, vel) {
    const s = p.pan(Math.sin(p.t * 9) * 0.35), g = p.gain(0, s), o = p.osc('sine', 100, g, 0.32), k = p.gain(0, s);
    sweep(o.frequency, p.t, [[0, 165], [0.07, 105], [0.3, 78]]);
    decay(g.gain, p.t, 0.3 * vel, 0.28); decay(k.gain, p.t, 0.05 * vel, 0.03);
    p.noise(p.filter('bandpass', 700, 0.8, k), 0.04);
  },
  clank(p, _n, _l, vel) {
    const g = p.gain(0, p.pan(0.3)), bp = p.filter('bandpass', 1250, 1.6, g);
    decay(g.gain, p.t, 0.1 * vel, 0.2);
    for (const f of [412, 587, 911]) p.osc('square', f, bp, 0.21);
  },
  rim(p, _n, _l, vel) {
    const g = p.gain(0, p.pan(-0.3)), o = p.osc('triangle', 780, g, 0.06), k = p.gain();
    sweep(o.frequency, p.t, [[0, 900], [0.03, 640]]);
    decay(g.gain, p.t, 0.17 * vel, 0.045, 0.0015); decay(k.gain, p.t, 0.04 * vel, 0.018, 0.001);
    p.noise(p.filter('bandpass', 2200, 1, k), 0.03);
  },
};
