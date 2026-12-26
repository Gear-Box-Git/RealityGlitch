/** Note names, scales, chord symbols and the automatic pad voicer. Pure data, runs anywhere. */
const PC: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
} as const;
export type Mode = keyof typeof SCALES;

const accidental = (s: string) => (s === '#' ? 1 : s === 'b' ? -1 : 0);
export const pitchClass = (s: string): number => (PC[s[0].toLowerCase()] + accidental(s[1]) + 12) % 12;
/** 'c4' is 60. */
export function midi(name: string): number {
  const m = /^([a-g])([#b]?)(\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  return PC[m[1]] + accidental(m[2]) + (Number(m[3]) + 1) * 12;
}
export const hz = (m: number): number => 440 * 2 ** ((m - 69) / 12);

/** Four voices each. Ninth chords leave the root to the bass. */
const QUALITY: Record<string, number[]> = {
  '': [0, 4, 7, 0], m: [0, 3, 7, 0], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 7: [0, 4, 7, 10], m9: [2, 3, 7, 10], maj9: [2, 4, 7, 11],
  add9: [0, 2, 4, 7], sus4: [0, 5, 7, 0], '7sus4': [0, 5, 7, 10],
};
export interface Chord { root: number; bass: number; fifth: number; pcs: number[]; tones: Set<number>; }
export function chord(sym: string): Chord {
  const m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(sym);
  if (!m || !QUALITY[m[2]]) throw new Error(`bad chord ${sym}`);
  const root = pitchClass(m[1]), pcs = QUALITY[m[2]].map((i) => (root + i) % 12);
  return { root, bass: m[3] ? pitchClass(m[3]) : root, fifth: (root + 7) % 12, pcs, tones: new Set([root, ...pcs]) };
}

const LOW = 52, HIGH = 75, CENTRE = 62;
function candidates(pcs: number[]): number[][] {
  let sets: number[][] = [[]];
  for (const pc of pcs) {
    const next: number[][] = [];
    for (const s of sets) for (let n = LOW + ((pc - LOW + 120) % 12); n <= HIGH; n += 12) if (!s.includes(n)) next.push([...s, n]);
    sets = next;
  }
  return sets.map((s) => s.sort((a, b) => a - b)).filter((s) => s[3] - s[0] <= 19 && s.every((n, i) => !i || (n - s[i - 1] <= 9 && (n - s[i - 1] > 1 || i > 1))));
}
/** Pick the inversion of each chord that moves the four voices least, wrapping round the loop. */
export function voiceLead(chords: Chord[], from?: number[]): number[][] {
  let prev = from, out: number[][] = [];
  for (let pass = 0; pass < (from ? 1 : 3); pass++) {
    out = chords.map((c) => {
      const cost = (s: number[]) => {
        const mean = Math.abs((s[0] + s[1] + s[2] + s[3]) / 4 - CENTRE);
        return prev ? s.reduce((n, v, i) => n + Math.abs(v - prev![i]) ** 1.3, 0) + Math.max(0, mean - 2) * 2 : mean;
      };
      return (prev = candidates(c.pcs).reduce((a, b) => (cost(b) < cost(a) ? b : a)));
    });
  }
  return out;
}
