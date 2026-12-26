import { chord, midi, pitchClass, voiceLead, type Chord, type Mode } from './theory.ts';

/**
 * Compact track format. One step is a sixteenth note.
 * - chords: one symbol per bar, `A~B` splits a bar in half, bars separated by spaces.
 * - lead:   `note:steps`, `-:steps` is a rest, `|` ends a bar (checked).
 * - bass:   one character per step: 1 root (or slash bass), 5 fifth, 8 octave, `.` hold, `_` silence. Bars cycle.
 * - arp:    one character per step: 0-7 climbs the pad voicing, `.` nothing. Bars cycle.
 * - drums:  [layer, drum, pattern] with x loud, o soft. Bars cycle.
 */
export type LeadVoice = 'warm' | 'flute' | 'mallet' | 'brass';
export type DrumVoice = 'kick' | 'snare' | 'brush' | 'hat' | 'shaker' | 'tom' | 'clank' | 'rim';
export type Voice = 'pad' | 'bass' | 'arp' | 'strings' | 'stab' | 'riser' | LeadVoice | DrumVoice;
export interface TrackDef {
  id: string; name: string; bpm: number;
  /** Steps in a bar: 16, or 12 for a lilting six-eight. */
  bar: number;
  /** Share of a step by which every second step is late. */
  swing: number;
  key: string; mode: Mode;
  /** Notes allowed outside the scale, for cadences. */
  borrowed?: string;
  /** Evens out loudness between tracks. */
  gain: number;
  /** Pad filter colour, 0 dark to 1 bright. */
  bright: number;
  chords: string; lead: string; leadVoice: LeadVoice; bass: string; arp: string;
  drums: [layer: number, drum: DrumVoice, pattern: string][];
  /** Bars at the start that play once and are left out of the loop. */
  introBars?: number;
}
/** Layers: 0 always, 1 with one glitch, 2 with two or more, 3 in the last minute. */
export const LAYERS = 4;
export interface Note { step: number; layer: number; voice: Voice; notes: number[]; len: number; vel: number; }
export interface Score { def: TrackDef; root: number; steps: number; loopFrom: number; chords: Chord[]; voicings: number[][]; at: Note[][]; notes: Note[]; }

export function parseLead(src: string, bar: number): { step: number; note: number; len: number }[] {
  const out: { step: number; note: number; len: number }[] = [];
  let step = 0;
  src.split('|').forEach((text, i) => {
    for (const tok of text.trim().split(/\s+/)) {
      const [name, n] = tok.split(':'), len = Number(n);
      if (!(len > 0)) throw new Error(`bad token ${tok}`);
      if (name !== '-') out.push({ step, note: midi(name), len });
      step += len;
    }
    if (step !== (i + 1) * bar) throw new Error(`bar ${i + 1} ends at step ${step}`);
  });
  return out;
}
/** Cycle a multi-bar step pattern over the track. */
function cells(src: string, bar: number, steps: number): string[] {
  const s = src.replace(/\s+/g, '');
  if (s.length % bar) throw new Error(`pattern is not whole bars: ${src}`);
  return Array.from({ length: steps }, (_, i) => s[i % s.length]);
}
const inOctave = (pc: number, low: number) => low + ((pc - low + 120) % 12);

export function compile(def: TrackDef): Score {
  const bar = def.bar, notes: Note[] = [];
  const spans: { step: number; len: number; c: Chord }[] = [];
  def.chords.trim().split(/\s+/).forEach((b, i) => {
    const parts = b.split('~');
    parts.forEach((sym, j) => spans.push({ step: i * bar + (j * bar) / parts.length, len: bar / parts.length, c: chord(sym) }));
  });
  const steps = def.chords.trim().split(/\s+/).length * bar, loopFrom = (def.introBars ?? 0) * bar;
  const loop = voiceLead(spans.filter((s) => s.step >= loopFrom).map((s) => s.c));
  const intro = spans.filter((s) => s.step < loopFrom);
  const voicings = [...(intro.length ? voiceLead(intro.map((s) => s.c), loop[0]) : []), ...loop];
  const spanAt = Array.from({ length: steps }, (_, i) => spans.findIndex((s) => i >= s.step && i < s.step + s.len));
  const add = (step: number, layer: number, voice: Voice, n: number[], len: number, vel = 1) => notes.push({ step, layer, voice, notes: n, len, vel });

  spans.forEach((s, i) => {
    add(s.step, 0, 'pad', voicings[i], s.len);
    add(s.step, 2, 'strings', [voicings[i][3] + 12, voicings[i][1] + 12], s.len);
    // Last minute: the chord hammered on a broken 3+3+2 figure.
    for (let k = 0; k < s.len; k++) if ([0, 3, 6].includes((s.step + k) % 8)) add(s.step + k, 3, 'stab', voicings[i].slice(0, 3).map((n) => n - 12), 2, k ? 0.7 : 1);
  });
  for (let b = 0; b < steps / bar; b += 4) add((b + 2) * bar, 3, 'riser', [], bar * 2);
  for (const n of parseLead(def.lead, bar)) add(n.step, 0, def.leadVoice, [n.note], n.len);

  const bass = cells(def.bass, bar, steps);
  bass.forEach((c, i) => {
    if (c === '.' || c === '_') return;
    let len = 1;
    while (i + len < steps && bass[i + len] === '.') len++;
    const ch = spans[spanAt[i]].c, low = inOctave(ch.bass, 28);
    add(i, 0, 'bass', [c === '1' ? low : c === '8' ? low + 12 : inOctave(ch.fifth, low)], len, i % bar ? 0.8 : 1);
  });
  cells(def.arp, bar, steps).forEach((c, i) => {
    if (c === '.') return;
    const v = voicings[spanAt[i]], k = Number(c);
    add(i, 1, 'arp', [v[k % 4] + (k > 3 ? 12 : 0) + 12], 2, i % 4 ? 0.75 : 1);
  });
  const crash: TrackDef['drums'] = bar === 12
    ? [[3, 'kick', 'x.....x.....'], [3, 'tom', 'x..x..x.x.x.'], [3, 'hat', 'x.o.o.x.o.o.']]
    : [[3, 'kick', 'x...x...x...x...'], [3, 'tom', '..x..x.x..x..x.x ..x..x.x..x.xxxx'], [3, 'hat', '..x...x...x...x.']];
  for (const [layer, drum, pattern] of [...def.drums, ...crash]) {
    cells(pattern, bar, steps).forEach((c, i) => { if (c !== '.') add(i, layer, drum, [], 1, c === 'x' ? 1 : 0.5); });
  }
  const at: Note[][] = Array.from({ length: steps }, () => []);
  for (const n of notes) at[n.step].push(n);
  return { def, root: pitchClass(def.key), steps, loopFrom, chords: spans.map((s) => s.c), voicings, at, notes };
}
