import { Patch, decay, hold, sweep } from './voice.ts';
import { hz } from './theory.ts';

/** What a sound may be told about the moment it happens in. */
export interface Hit {
  /** Pitch multiplier for the rival: small and light is high. */
  body: number;
  /** 0..1, how hard, how far along, how high the score. */
  force: number;
  /** Pitch class of the music, so chimes agree with it. */
  root: number;
  n: number;
  id: string;
  reduce: boolean;
}
export const PLAIN: Hit = { body: 1, force: 0.6, root: 2, n: 0, id: '', reduce: false };
interface Recipe { play: (p: Patch, h: Hit) => void; /** Higher survives when voices run out. */ rank: number; /** Shortest time between two of these. */ gap: number; wet: number; }

/** Fits every place: all of them are minor in colour. */
const PENTA = [0, 3, 5, 7, 10];
const tonic = (root: number, low: number) => low + ((root - low + 120) % 12);
/** Climb a pentatonic ladder in the key of the music, topping out rather than getting shrill. */
const ladder = (root: number, i: number) => { const k = Math.min(9, i); return tonic(root, 57) + PENTA[k % 5] + 12 * Math.floor(k / 5); };
const hash = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

/** A burst of filtered air: [from Hz, to Hz]. */
function puff(p: Patch, level: number, len: number, from: number, to: number, q = 0.8, at = 0, attack = 0.004): void {
  const g = p.gain(), bp = p.filter('bandpass', from, q, g), t = p.t + at;
  sweep(bp.frequency, t, [[0, from], [len, to]]);
  decay(g.gain, t, level, len, attack);
  p.noise(bp, len + attack + 0.01, at);
}
/** A pitched body: glides from one pitch to another while it dies away. */
function blip(p: Patch, type: OscillatorType, level: number, len: number, from: number, to = from, at = 0, attack = 0.004): void {
  const g = p.gain(), o = p.osc(type, from, g, len + attack + 0.01, 0, at);
  if (to !== from) sweep(o.frequency, p.t + at, [[0, from], [len * 0.7, to]]);
  decay(g.gain, p.t + at, level, len, attack);
}
const thud = (p: Patch, level: number, from: number, to: number, len: number, at = 0) => blip(p, 'sine', level, len, from, to, at, 0.003);
/** Glassy two-part chime. */
function chime(p: Patch, note: number, level: number, len: number, at = 0): void {
  const f = hz(note);
  blip(p, 'triangle', level, len, f, f, at); blip(p, 'sine', level * 0.3, len * 0.4, f * 2.76, f * 2.76, at);
}
/** Broken data: random steps of a dull square, always the same for the same seed. */
function shards(p: Patch, level: number, len: number, seed: number, low: number, high: number, at = 0): void {
  const lp = p.filter('lowpass', 2200, 0.4), g = p.gain(0, lp), o = p.osc('square', low, g, len + 0.02, 0, at);
  let s = seed;
  for (let d = 0; d < len; d += 0.03) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    o.frequency.setValueAtTime(low + ((s >>> 8) % 1000) / 1000 * (high - low), p.t + at + d);
  }
  hold(g.gain, p.t + at, level, 0.006, len * 0.4, len * 0.55);
}

export const SFX = {
  jump: { rank: 2, gap: 0.03, wet: 0.1, play(p, h) { blip(p, 'triangle', 0.32, 0.15, 210 * h.body, 500 * h.body); puff(p, 0.12, 0.09, 700, 1500); } },
  airjump: { rank: 2, gap: 0.03, wet: 0.2, play(p, h) { blip(p, 'triangle', 0.25, 0.17, 280 * h.body, 660 * h.body); puff(p, 0.16, 0.2, 500, 2200, 0.7); } },
  walljump: { rank: 2, gap: 0.03, wet: 0.15, play(p, h) { puff(p, 0.2, 0.07, 1500, 700); blip(p, 'triangle', 0.29, 0.15, 240 * h.body, 560 * h.body, 0.025); } },
  land: {
    rank: 1, gap: 0.03, wet: 0.08,
    play(p, h) {
      const v = 0.12 + h.force * 0.4;
      thud(p, v, (90 + 60 * h.force) * h.body, 44 * h.body, 0.12 + h.force * 0.14); puff(p, v * 1.2, 0.06 + h.force * 0.08, 1300, 450); blip(p, 'triangle', v * 0.45, 0.08, 260 * h.body, 120 * h.body);
    },
  },
  'step-stone': { rank: 0, gap: 0.035, wet: 0.06, play(p, h) { thud(p, 0.1, 150 * h.body, 85 * h.body, 0.06); puff(p, 0.24, 0.05, 1300 * h.body, 700); } },
  'step-metal': { rank: 0, gap: 0.035, wet: 0.22, play(p, h) { thud(p, 0.07, 150 * h.body, 95 * h.body, 0.05); blip(p, 'triangle', 0.035, 0.13, 523 * h.body); blip(p, 'sine', 0.022, 0.1, 791 * h.body); puff(p, 0.12, 0.03, 1900, 1300); } },
  'step-wood': { rank: 0, gap: 0.035, wet: 0.08, play(p, h) { blip(p, 'triangle', 0.13, 0.055, 260 * h.body, 170 * h.body); puff(p, 0.2, 0.04, 800, 500, 1.5); } },
  'step-water': { rank: 0, gap: 0.035, wet: 0.3, play(p, h) { blip(p, 'sine', 0.06, 0.12, 640 * h.body, 700 * h.body); puff(p, 0.12, 0.05, 1500, 2100, 1.2); } },
  /** Null does not quite touch the ground: a crumb of static. */
  'step-static': { rank: 0, gap: 0.035, wet: 0.2, play(p) { puff(p, 0.2, 0.035, 2600, 1800, 2.2); puff(p, 0.13, 0.02, 1400, 1400, 3, 0.045); } },
  grab: { rank: 4, gap: 0.02, wet: 0.35, play(p, h) { const n = ladder(h.root, 3); chime(p, n, 0.15, 0.22); chime(p, n + 5, 0.17, 0.42, 0.065); } },
  bank: {
    rank: 6, gap: 0.02, wet: 0.4,
    play(p, h) {
      const n = ladder(h.root, Math.max(0, h.n - 1)) - 12;
      [0, 7, 12].forEach((i, k) => chime(p, n + i, 0.15, 0.3 + k * 0.17, k * 0.075));
      blip(p, 'triangle', 0.14, 0.5, hz(n)); puff(p, 0.05, 0.4, 900, 3000, 0.8, 0.1, 0.1);
    },
  },
  'act-vex': {
    rank: 4, gap: 0.05, wet: 0.3,
    play(p) {
      puff(p, 0.5, 0.26, 800, 3200, 2.2, 0, 0.02); puff(p, 0.12, 0.16, 3000, 900, 1.2, 0.1);
      const lp = p.filter('lowpass', 1800, 2), g = p.gain(0, lp), o = p.osc('sawtooth', 300, g, 0.3, 9), o2 = p.osc('sawtooth', 300, g, 0.3, -9);
      for (const q of [o, o2]) sweep(q.frequency, p.t, [[0, 280], [0.07, 640], [0.26, 420]]);
      decay(g.gain, p.t, 0.1, 0.26, 0.012);
    },
  },
  'act-brick': {
    rank: 4, gap: 0.05, wet: 0.16,
    play(p) {
      const lp = p.filter('lowpass', 900, 3), g = p.gain(0, lp), o = p.osc('sawtooth', 60, g, 0.14);
      sweep(o.frequency, p.t, [[0, 62], [0.1, 150]]);
      hold(g.gain, p.t, 0.14, 0.02, 0.08, 0.04);
      thud(p, 0.55, 150, 42, 0.26, 0.1); puff(p, 0.8, 0.13, 1600, 300, 0.7, 0.1);
      for (const f of [233, 349, 541]) blip(p, 'square', 0.022, 0.16, f, f, 0.105);
    },
  },
  'act-zip': {
    rank: 4, gap: 0.05, wet: 0.2,
    play(p) {
      puff(p, 0.42, 0.42, 300, 1700, 0.7, 0, 0.02);
      const lp = p.filter('lowpass', 700, 1), g = p.gain(0, lp), o = p.osc('sawtooth', 80, g, 0.42);
      sweep(o.frequency, p.t, [[0, 75], [0.3, 240]]); decay(g.gain, p.t, 0.22, 0.38, 0.02);
      blip(p, 'triangle', 0.12, 0.3, 240, 760, 0.02);
    },
  },
  'act-null': {
    rank: 4, gap: 0.05, wet: 0.45,
    play(p) {
      // Sucked out of the picture, a hole, and back.
      const g = p.gain(), bp = p.filter('bandpass', 600, 1.6, g);
      sweep(bp.frequency, p.t, [[0, 500], [0.09, 2400]]);
      g.gain.setValueAtTime(0, p.t); g.gain.linearRampToValueAtTime(0.4, p.t + 0.085); g.gain.linearRampToValueAtTime(0, p.t + 0.092);
      p.noise(bp, 0.1);
      shards(p, 0.055, 0.09, 91, 200, 1100, 0.02);
      blip(p, 'sine', 0.26, 0.3, 520, 130, 0.12); blip(p, 'sine', 0.09, 0.34, 780, 195, 0.125); puff(p, 0.1, 0.1, 2200, 700, 1, 0.12);
    },
  },
  hit: { rank: 5, gap: 0.03, wet: 0.16, play(p, h) { thud(p, 0.5, 210 * h.body, 58, 0.2); puff(p, 0.85, 0.12, 2000, 450, 0.6); blip(p, 'square', 0.09, 0.09, 330 * h.body, 120); } },
  fall: {
    rank: 4, gap: 0.05, wet: 0.35,
    play(p, h) {
      const g = p.gain(), o = p.osc('triangle', 500, g, 0.85), v = p.gain(9, o.frequency);
      p.osc('sine', 9, v, 0.85);
      sweep(o.frequency, p.t, [[0, 500 * h.body], [0.75, 85]]); decay(g.gain, p.t, 0.24, 0.8, 0.02); puff(p, 0.1, 0.6, 1300, 220);
    },
  },
  respawn: { rank: 4, gap: 0.05, wet: 0.5, play(p, h) { const n = ladder(h.root, 0); puff(p, 0.12, 0.3, 300, 1800, 1, 0, 0.22); [0, 7, 12].forEach((i, k) => blip(p, 'triangle', 0.1, 0.5, hz(n + i), hz(n + i), 0.12 + k * 0.05, 0.05)); } },
  pin: {
    rank: 7, gap: 0.05, wet: 0.5,
    play(p, h) {
      const n = ladder(h.root, 0);
      blip(p, 'sine', 0.32, 0.34, 150, 440, 0, 0.012); puff(p, 0.16, 0.45, 500, 3200, 0.9, 0, 0.05);
      [0, 7, 14].forEach((i, k) => blip(p, 'triangle', 0.075, 1, hz(n + i), hz(n + i), 0.06 + k * 0.03, 0.03));
    },
  },
  pinend: { rank: 5, gap: 0.05, wet: 0.45, play(p, h) { const n = ladder(h.root, 0); blip(p, 'sine', 0.22, 0.3, 420, 130, 0, 0.012); puff(p, 0.1, 0.28, 2400, 420, 0.9, 0, 0.02); blip(p, 'triangle', 0.06, 0.4, hz(n + 7), hz(n)); } },
  splash: { rank: 3, gap: 0.05, wet: 0.25, play(p, h) { puff(p, 0.36, 0.32, 1300, 420, 0.6, 0, 0.01); thud(p, 0.16, 130 * h.body, 60, 0.14); [310, 420, 370].forEach((f, k) => blip(p, 'sine', 0.07, 0.09, f * h.body, f * 1.7 * h.body, 0.08 + k * 0.07)); } },
  echo: {
    rank: 2, gap: 0.04, wet: 0.7,
    play(p, h) { const f = hz(ladder(h.root, 1)); [0, 0.11, 0.22].forEach((at, k) => { blip(p, 'sine', 0.13 / (k + 1), 0.24, f, f * 0.985, at, 0.02); blip(p, 'triangle', 0.045 / (k + 1), 0.2, f * 1.5, f * 1.48, at, 0.02); }); },
  },
  /** Ticks towards a glitch. force runs 0 to 1. */
  warn: {
    rank: 7, gap: 0.04, wet: 0.2,
    play(p, h) { const f = 260 + 300 * h.force, v = 0.09 + 0.12 * h.force; blip(p, 'triangle', v * 1.3, 0.07, f, f * 0.92); puff(p, v * 0.9, 0.04, 1300 + 900 * h.force, 900, 1.5); if (h.force > 0.5) shards(p, 0.03 * h.force, 0.05, h.n * 77 + 5, 180, 900); },
  },
  glitch: {
    rank: 9, gap: 0.1, wet: 0.35,
    play(p, h) {
      const k = h.reduce ? 0.6 : 1, seed = hash(h.id);
      thud(p, 0.6 * k, 150, 34, 0.6); puff(p, 0.34 * k, 0.4, 2400, 180, 0.7);
      if (!h.reduce) { shards(p, 0.085, 0.3, seed, 90, 1300); shards(p, 0.05, 0.16, seed + 9, 200, 900, 0.32); }
      // Each rule change leaves its own aftertaste.
      if (h.id === 'gravity') blip(p, 'triangle', 0.16 * k, 0.6, 110, 520, 0.12, 0.05);
      else if (h.id === 'scale') { blip(p, 'triangle', 0.14 * k, 0.35, 190, 560, 0.12); blip(p, 'triangle', 0.14 * k, 0.4, 380, 110, 0.3); }
      else if (h.id === 'swap') for (let i = 0; i < 4; i++) blip(p, 'sine', 0.13 * k, 0.12, 220 + i * 60, 420 + i * 90, 0.14 + i * 0.09);
      else if (h.id === 'echo') for (let i = 0; i < 4; i++) blip(p, 'triangle', (0.16 * k) / (i + 1), 0.2, 392, 380, 0.12 + i * 0.13);
      else { const f = 160 + (seed % 5) * 45; blip(p, 'triangle', 0.14 * k, 0.5, f, f * (seed % 2 ? 2 : 0.5), 0.14); }
    },
  },
  unglitch: { rank: 5, gap: 0.05, wet: 0.5, play(p, h) { const n = ladder(h.root, 0); puff(p, 0.14, 0.4, 300, 2000, 1, 0, 0.15); [0, 7].forEach((i, k) => blip(p, 'triangle', 0.11, 0.6, hz(n + i) * 0.94, hz(n + i), 0.05 + k * 0.07, 0.05)); } },
  crash: {
    rank: 10, gap: 0.5, wet: 0.4,
    play(p) {
      const g = p.gain(), lp = p.filter('lowpass', 420, 0.8, g);
      sweep(lp.frequency, p.t, [[0, 520], [0.5, 240], [3.6, 70]]); decay(g.gain, p.t, 1.1, 3.6, 0.03);
      p.noise(lp, 3.7, 0, 0.6);
      thud(p, 0.65, 95, 30, 1.6); thud(p, 0.3, 70, 27, 2.4, 0.35);
      [0.05, 0.4, 0.62, 1.15].forEach((at, i) => puff(p, 0.5 - i * 0.07, 0.17, 1600 - i * 200, 260, 0.6, at));
    },
  },
  islandfall: {
    rank: 6, gap: 0.08, wet: 0.35,
    play(p) {
      [0, 0.06, 0.15].forEach((at, i) => puff(p, 0.34 - i * 0.07, 0.07, 1700 - i * 350, 500, 0.7, at));
      thud(p, 0.36, 120, 36, 0.9, 0.12);
      const g = p.gain(), lp = p.filter('lowpass', 500, 0.7, g), t = p.t + 0.15;
      sweep(lp.frequency, t, [[0, 700], [1.2, 90]]); decay(g.gain, t, 0.42, 1.2, 0.08); p.noise(lp, 1.3, 0.15, 0.7);
    },
  },
  islandcrack: { rank: 5, gap: 0.08, wet: 0.3, play(p) { [0, 0.05, 0.13, 0.24].forEach((at, i) => puff(p, 0.4 - i * 0.07, 0.05, 1500 - i * 260, 480, 0.8, at)); thud(p, 0.24, 85, 50, 0.5, 0.04); } },
  islandrise: { rank: 4, gap: 0.08, wet: 0.4, play(p, h) { blip(p, 'triangle', 0.24, 0.7, 60, 170, 0, 0.12); puff(p, 0.2, 0.7, 180, 900, 0.7, 0, 0.2); const n = tonic(h.root, 57); blip(p, 'triangle', 0.08, 0.5, hz(n), hz(n), 0.35, 0.08); } },
  /** Moments inside a glitch, by the id of the sim's `glitchfx` event. */
  'fx-bounce': { rank: 2, gap: 0.04, wet: 0.15, play(p, h) { blip(p, 'triangle', 0.26, 0.26, 130 * h.body, 390 * h.body); blip(p, 'sine', 0.12, 0.2, 200 * h.body, 610 * h.body, 0.03); } },
  'fx-swapbody': { rank: 5, gap: 0.06, wet: 0.45, play(p) { blip(p, 'triangle', 0.2, 0.3, 240, 600, 0, 0.02); blip(p, 'triangle', 0.2, 0.3, 600, 240, 0, 0.02); shards(p, 0.045, 0.14, 41, 200, 1000, 0.06); } },
  'fx-rewind': { rank: 5, gap: 0.06, wet: 0.4, play(p) { [0, 0.07, 0.13, 0.18].forEach((at, i) => blip(p, 'triangle', 0.17, 0.07, 620 - i * 90, 380 - i * 60, at, 0.02)); puff(p, 0.2, 0.26, 1900, 500, 1, 0, 0.16); } },
  'fx-savehop': { rank: 6, gap: 0.1, wet: 0.55, play(p, h) { const n = tonic(h.root, 57); [12, 7, 0].forEach((i, k) => chime(p, n + i, 0.13, 0.35, k * 0.07)); } },
  'fx-missing': { rank: 4, gap: 0.06, wet: 0.3, play(p) { shards(p, 0.06, 0.16, 17, 140, 800); blip(p, 'sine', 0.24, 0.25, 330, 80, 0.05); } },
  'fx-loaded': { rank: 3, gap: 0.06, wet: 0.25, play(p) { shards(p, 0.03, 0.08, 23, 200, 900); thud(p, 0.3, 150, 90, 0.12, 0.05); blip(p, 'triangle', 0.14, 0.14, 330, 330, 0.05); } },
  'fx-tilt': { rank: 5, gap: 0.2, wet: 0.4, play(p) { blip(p, 'triangle', 0.24, 0.9, 82, 62, 0, 0.12); puff(p, 0.24, 0.8, 260, 620, 1.4, 0, 0.2); } },
  'fx-magnet': { rank: 5, gap: 0.2, wet: 0.3, play(p) { const lp = p.filter('lowpass', 600, 2), g = p.gain(0, lp); for (const f of [98, 99.6]) p.osc('sawtooth', f, g, 0.62); decay(g.gain, p.t, 0.16, 0.55, 0.05); thud(p, 0.3, 120, 60, 0.18); } },
  'fx-impact': { rank: 6, gap: 0.05, wet: 0.25, play(p) { thud(p, 0.65, 130, 34, 0.5); puff(p, 0.5, 0.2, 900, 160, 0.6); } },
  'fx-stomp': { rank: 5, gap: 0.04, wet: 0.15, play(p) { blip(p, 'triangle', 0.32, 0.16, 300, 110); puff(p, 0.4, 0.08, 1200, 400); blip(p, 'triangle', 0.16, 0.14, 200, 440, 0.07); } },
  'fx-tag': { rank: 5, gap: 0.05, wet: 0.3, play(p, h) { const n = tonic(h.root, 57); chime(p, n + 12, 0.14, 0.14); chime(p, n + 7, 0.15, 0.24, 0.06); } },
  'fx-wrap': { rank: 2, gap: 0.05, wet: 0.45, play(p) { puff(p, 0.28, 0.2, 500, 2200, 1.4, 0, 0.05); blip(p, 'sine', 0.1, 0.18, 260, 520); } },
  'fx-pop': { rank: 4, gap: 0.04, wet: 0.3, play(p) { blip(p, 'sine', 0.3, 0.09, 380, 900); puff(p, 0.3, 0.06, 1800, 1100); shards(p, 0.035, 0.12, 63, 200, 1000, 0.05); } },
  'fx-boop': { rank: 5, gap: 0.05, wet: 0.2, play(p) { blip(p, 'triangle', 0.36, 0.2, 190, 120); blip(p, 'square', 0.05, 0.14, 285, 180); puff(p, 0.3, 0.09, 800, 300); } },
  'fx-giant': { rank: 6, gap: 0.2, wet: 0.45, play(p) { [0, 0.3].forEach((at) => { blip(p, 'triangle', 0.24, 0.32, 150, 118, at, 0.05); blip(p, 'triangle', 0.1, 0.28, 302, 238, at, 0.05); }); } },
  'fx-scare': { rank: 2, gap: 0.12, wet: 0.3, play(p) { [0, 0.06, 0.12].forEach((at, i) => blip(p, 'triangle', 0.13, 0.055, 480 + i * 70, 620 + i * 80, at)); } },
  'fx-eject': { rank: 2, gap: 0.08, wet: 0.2, play(p) { puff(p, 0.3, 0.08, 500, 1400, 1.2); blip(p, 'sine', 0.2, 0.1, 160, 340); } },
  'fx-corelost': { rank: 3, gap: 0.05, wet: 0.5, play(p, h) { const n = tonic(h.root, 57); blip(p, 'triangle', 0.12, 0.4, hz(n + 7), hz(n + 7) * 0.5, 0, 0.01); } },
  crate: { rank: 3, gap: 0.05, wet: 0.14, play(p, h) { const v = 0.18 + h.force * 0.3; thud(p, v, 190, 84, 0.13); puff(p, v * 1.2, 0.08, 850, 420, 1.1); blip(p, 'triangle', v * 0.3, 0.06, 410, 290); } },
  corespawn: { rank: 1, gap: 0.05, wet: 0.7, play(p, h) { const n = ladder(h.root, 5); blip(p, 'sine', 0.045, 0.5, hz(n), hz(n), 0, 0.06); blip(p, 'sine', 0.035, 0.5, hz(n + 7), hz(n + 7), 0.09, 0.06); } },
  count: { rank: 9, gap: 0.05, wet: 0.3, play(p, h) { const n = tonic(h.root, 50); blip(p, 'triangle', 0.28, 0.26, hz(n)); blip(p, 'triangle', 0.26, 0.24, hz(n + 12)); thud(p, 0.3, 110, 50, 0.16); puff(p, 0.16, 0.05, 1600, 900); } },
  go: { rank: 9, gap: 0.05, wet: 0.45, play(p, h) { const n = tonic(h.root, 50); [0, 12, 19, 24].forEach((i) => blip(p, 'triangle', i ? 0.13 : 0.26, 0.9, hz(n + i))); thud(p, 0.5, 140, 42, 0.35); puff(p, 0.2, 0.5, 700, 2600, 0.7, 0, 0.03); } },
  /** The last ten seconds: n counts down, the pitch climbs. */
  final: {
    rank: 9, gap: 0.05, wet: 0.25,
    play(p, h) {
      const n = tonic(h.root, 52) + PENTA[Math.min(4, Math.max(0, Math.floor((10 - h.n) / 2)))], hot = h.n <= 3;
      blip(p, 'triangle', hot ? 0.3 : 0.24, 0.2, hz(n)); blip(p, 'triangle', 0.13, 0.16, hz(n + 12)); if (hot) blip(p, 'triangle', 0.2, 0.2, hz(n + 7), hz(n + 7), 0.11);
      thud(p, 0.42, 88, 44, 0.16); thud(p, 0.3, 80, 42, 0.18, 0.2);
    },
  },
  over: {
    rank: 10, gap: 0.5, wet: 0.55,
    play(p, h) {
      const n = tonic(h.root, 38), lp = p.filter('lowpass', 1600, 0.6), g = p.gain(0, lp);
      sweep(lp.frequency, p.t, [[0, 700], [0.15, 1900], [2.2, 300]]); decay(g.gain, p.t, 0.09, 2.4, 0.02);
      for (const i of [0, 7, 12, 19, 24]) for (const d of [-7, 7]) p.osc('sawtooth', hz(n + i), g, 2.44, d);
      thud(p, 0.6, 120, 36, 1.1); puff(p, 0.2, 1.4, 2600, 300, 0.6);
    },
  },
  'ui-move': { rank: 8, gap: 0.02, wet: 0.1, play(p) { blip(p, 'triangle', 0.24, 0.07, 440, 494); puff(p, 0.03, 0.02, 1800, 1400); } },
  'ui-ok': { rank: 8, gap: 0.02, wet: 0.25, play(p) { chime(p, 69, 0.13, 0.12); chime(p, 74, 0.15, 0.26, 0.06); } },
  'ui-back': { rank: 8, gap: 0.02, wet: 0.2, play(p) { chime(p, 69, 0.15, 0.12); chime(p, 62, 0.2, 0.24, 0.06); } },
  'ui-start': { rank: 9, gap: 0.05, wet: 0.45, play(p) { [50, 57, 62, 69, 74].forEach((n, i) => chime(p, n, 0.13, 0.7, i * 0.06)); thud(p, 0.4, 130, 44, 0.4); puff(p, 0.12, 0.6, 500, 2600, 0.7, 0, 0.1); } },
  'ui-error': { rank: 8, gap: 0.05, wet: 0.1, play(p) { for (const at of [0, 0.1]) { blip(p, 'triangle', 0.26, 0.1, 247, 220, at); blip(p, 'square', 0.06, 0.09, 233, 208, at); } } },
} satisfies Record<string, Recipe>;
export type SfxName = keyof typeof SFX;
export const isSfx = (n: string): n is SfxName => Object.hasOwn(SFX, n);
export const recipe = (n: SfxName): Recipe => SFX[n];
