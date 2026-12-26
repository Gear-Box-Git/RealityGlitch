import type { TrackDef } from './score.ts';

/**
 * Original music for The Reality Glitch. One idea runs through all of it: a long fifth, a leap up to the
 * tonic and a fall back (A D C A in the title). Every place bends it into its own key and gait.
 */
export const TRACKS: TrackDef[] = [
  {
    id: 'title', name: 'Eighteen Forty-Two', bpm: 80, bar: 16, swing: 0, key: 'D', mode: 'minor', borrowed: 'C#', gain: 1, bright: 0.35,
    chords: 'Dm9 Bbmaj7 Fadd9 C Dm9 Bbmaj7 Gm9 A7sus4~A7  Bbmaj7 C Am7 Dm9 Gm9 Am7 Bbmaj7 C',
    leadVoice: 'warm',
    lead: `a4:6 d5:2 c5:4 a4:4 | g4:2 a4:2 f4:8 -:4 | a4:6 c5:2 g4:4 f4:4 | e4:4 f4:2 g4:8 -:2
         | a4:6 d5:2 e5:4 f5:4 | d5:10 -:2 c5:2 bb4:2 | a4:4 bb4:4 g4:4 d4:4 | a4:6 g4:2 e4:6 -:2
         | d5:6 f5:2 a5:6 g5:2 | g5:4 e5:4 c5:6 -:2 | c5:6 e5:2 g5:6 f5:2 | e5:2 f5:2 d5:10 -:2
         | bb4:6 d5:2 f5:4 d5:4 | c5:4 e5:4 a4:8 | bb4:4 a4:4 f4:8 | g4:12 -:4`,
    bass: '1.........5..... 1.......5...8...',
    arp: '0.2.4.2.5.4.2.1.',
    drums: [[0, 'kick', 'x.........o.....'], [0, 'brush', '....o.......o...'], [1, 'shaker', 'o.o.o.o.o.o.o.o.'], [2, 'snare', '....x.......x...'], [2, 'kick', '......x...x.....']],
  },
  {
    id: 'yard', name: 'Yard Nine', bpm: 100, bar: 16, swing: 0.16, key: 'E', mode: 'minor', gain: 1, bright: 0.4,
    chords: 'Em9 Em9 Cmaj7 D Em9 Em9 Am9 Bm7  Cmaj7 D G Em7 Am9 Bm7 Cmaj7 D',
    leadVoice: 'warm',
    lead: `-:4 b4:3 e5:3 d5:2 b4:4 | a4:2 b4:2 g4:6 -:6 | -:4 g4:3 b4:3 a4:2 g4:4 | f#4:6 e4:2 d4:4 -:4
         | -:4 b4:3 e5:3 f#5:2 g5:4 | f#5:2 e5:2 b4:6 -:6 | c5:6 b4:2 a4:4 e4:4 | f#4:4 a4:4 b4:6 -:2
         | e5:6 g5:2 f#5:2 e5:2 b4:4 | d5:4 a4:4 f#4:6 -:2 | b4:6 d5:2 g5:4 d5:4 | e5:8 -:4 d5:2 e5:2
         | c5:4 e5:4 g5:4 e5:4 | d5:6 b4:2 f#4:6 -:2 | g4:4 b4:4 e5:4 b4:4 | a4:8 f#4:4 -:4`,
    bass: '1..1..8.1..5..8. 1..1..8.5..1..5.',
    arp: '0.2.1.3.2.4.3.1.',
    drums: [
      [0, 'kick', 'x.......x.o.....'], [0, 'brush', '..o.x.o...o.x.oo'],
      [1, 'clank', '......o.......o. ......o......oo.'], [1, 'hat', '..x...x...x...x.'],
      [2, 'snare', '....x.......x... ....x.......x..o'], [2, 'kick', '...x......x.....'],
    ],
  },
  {
    id: 'market', name: 'Lantern Street', bpm: 108, bar: 16, swing: 0.2, key: 'C', mode: 'dorian', gain: 1.17, bright: 0.5,
    chords: 'Cm9 F7 Cm9 F7 Ebmaj7 F Gm7 Cm9  Bbmaj7 F Gm7 Ebmaj7 Cm9 Dm7 Ebmaj7 F7',
    leadVoice: 'mallet',
    lead: `g4:3 c5:3 bb4:2 g4:3 a4:5 | f4:3 a4:3 c5:2 eb5:4 d5:2 c5:2 | g4:3 c5:3 bb4:2 g4:2 f4:2 eb4:4 | f4:6 a4:2 f4:4 -:4
         | g4:3 bb4:3 d5:2 eb5:4 d5:2 bb4:2 | c5:3 a4:3 f4:2 a4:6 -:2 | bb4:3 d5:3 f5:2 d5:4 bb4:4 | c5:3 bb4:3 g4:6 -:4
         | d5:6 f5:2 d5:3 bb4:3 a4:2 | c5:8 a4:2 c5:2 f5:2 eb5:2 | d5:6 bb4:2 g4:3 a4:3 bb4:2 | g4:10 -:2 bb4:2 d5:2
         | eb5:3 d5:3 c5:2 g4:4 bb4:4 | a4:3 c5:3 d5:2 f5:4 d5:4 | eb5:3 d5:3 bb4:2 g4:4 d5:4 | c5:6 a4:2 f4:4 -:4`,
    bass: '1.....5.8...5... 1.....5.1..5..8.',
    arp: '..2..4..2..5..4.',
    drums: [
      [0, 'kick', 'x.....o...x.....'], [0, 'shaker', 'o.o.x.o.o.o.x.o.'],
      [1, 'rim', 'x..x...x..x.x... ..x...x...x..x..'], [1, 'brush', '....x.......x...'],
      [2, 'tom', '..............x. ..........x..xx.'], [2, 'hat', '..x...x...x...x.'], [2, 'snare', '............x...'],
    ],
  },
  {
    id: 'rooftop', name: 'Above the Wires', bpm: 92, bar: 16, swing: 0, key: 'B', mode: 'minor', gain: 0.94, bright: 0.6,
    chords: 'Gmaj9 A Bm7 F#m7 Gmaj9 A D F#m7  Em9 F#m7 Gmaj7 A Bm7 A/C# D Asus4~A',
    leadVoice: 'flute',
    lead: `-:4 f#4:4 b4:4 d5:4 | c#5:10 b4:2 a4:4 | f#4:4 a4:2 b4:10 | -:8 a4:4 c#5:4
         | d5:6 e5:2 f#5:8 | e5:6 c#5:2 a4:8 | d5:4 f#5:4 a5:6 g5:2 | f#5:4 e5:4 c#5:8
         | b4:6 e5:2 g5:4 f#5:4 | e5:4 c#5:4 a4:6 -:2 | b4:6 d5:2 f#5:4 g5:4 | e5:12 -:4
         | d5:6 f#5:2 b5:4 a5:4 | a5:4 e5:4 c#5:6 -:2 | f#5:6 e5:2 d5:4 a4:4 | d5:8 c#5:6 -:2`,
    bass: '1.....1.....5... 1.....8.....5...',
    arp: '0123454321234543',
    drums: [
      [0, 'kick', 'x.........x.....'], [0, 'brush', '....o.....o.x...'],
      [1, 'shaker', 'xoooxoooxoooxooo'], [1, 'rim', '....x.......x...'],
      [2, 'snare', '....x.......x...'], [2, 'kick', '......x......x..'], [2, 'hat', '..x...x...x...x.'],
    ],
  },
  {
    id: 'harbour', name: 'Low Tide, Blue Hour', bpm: 84, bar: 12, swing: 0, key: 'F', mode: 'minor', borrowed: 'E', gain: 0.93, bright: 0.3,
    chords: 'Fm9 Dbmaj7 Ab Eb Fm9 Dbmaj7 Bbm9 C7sus4~C  Dbmaj7 Eb Cm7 Fm9 Bbm9 Cm7 Dbmaj7 Eb',
    leadVoice: 'flute',
    lead: `c5:6 f5:2 eb5:4 | c5:2 ab4:4 f4:6 | eb4:2 ab4:4 c5:4 bb4:2 | g4:6 bb4:6
         | c5:6 f5:2 g5:4 | ab5:6 f5:2 c5:4 | db5:6 c5:2 bb4:4 | c5:8 -:4
         | ab4:4 db5:2 f5:6 | eb5:4 bb4:2 g4:6 | eb5:4 c5:2 g4:6 | ab4:4 g4:2 f4:6
         | bb4:4 db5:2 f5:4 eb5:2 | eb5:6 g5:2 eb5:4 | f5:4 c5:2 ab4:6 | bb4:8 -:4`,
    bass: '1.....5...8. 1.....8...5.',
    arp: '0.1.2.4.2.1.',
    drums: [
      [0, 'kick', 'x.....o.....'], [0, 'brush', '......x...o.'],
      [1, 'shaker', 'x.o.o.x.o.o.'], [1, 'rim', '..........o. ....o.....o.'],
      [2, 'snare', '......x.....'], [2, 'tom', 'x........x.. x.....x..x.x'], [2, 'hat', '..x.x...x.x.'],
    ],
  },
  {
    id: 'warehouse', name: 'Night Shift', bpm: 112, bar: 16, swing: 0.08, key: 'C#', mode: 'phrygian', gain: 1.08, bright: 0.45,
    chords: 'C#m7 Dmaj7 C#m7 Bm7 C#m7 Dmaj7 F#m7 E  Amaj7 E F#m7 Dmaj7 Bm7 C#m7 Dmaj7 E',
    leadVoice: 'brass',
    lead: `-:2 c#4:2 g#4:4 f#4:2 g#4:2 e4:4 | -:2 d4:2 a4:4 f#4:2 a4:2 f#4:4 | -:2 c#4:2 g#4:4 b4:2 g#4:2 e4:4 | f#4:4 d4:4 b3:6 -:2
         | -:2 g#4:2 c#5:4 b4:2 c#5:2 g#4:4 | -:2 a4:2 d5:4 c#5:2 d5:2 a4:4 | c#5:6 b4:2 a4:4 f#4:4 | g#4:8 e4:4 -:4
         | c#5:6 e5:2 c#5:4 a4:4 | b4:6 g#4:2 e4:8 | a4:6 c#5:2 e5:4 c#5:4 | d5:6 c#5:2 a4:8
         | d5:4 f#5:4 d5:4 b4:4 | c#5:4 e5:4 g#4:8 | a4:4 d5:4 f#5:4 d5:4 | e5:6 b4:2 g#4:4 -:4`,
    bass: '1.1.._8.1.1.._5. 1.1.._8.1..5..8.',
    arp: '0..2..4..2..1.3.',
    drums: [
      [0, 'kick', 'x...o...x...o...'], [0, 'clank', '............o...'],
      [1, 'snare', '....x.......x...'], [1, 'hat', 'o.x.o.x.o.x.o.x.'],
      [2, 'clank', '..x..x....x..x.. ..x..x....x.x.x.'], [2, 'kick', '..........x..x..'], [2, 'tom', '................ ............x.xx'],
    ],
  },
  {
    id: 'tower', name: 'The Long Way Up', bpm: 104, bar: 16, swing: 0, key: 'A', mode: 'minor', borrowed: 'G#', gain: 1, bright: 0.5,
    chords: 'Am9 Em/G Fmaj7 C/E Dm9 Am/C Fmaj7 E7sus4~E7  Fmaj7 G Em7 Am9 Dm9 Em7 Fmaj7 E7sus4~E7',
    leadVoice: 'brass',
    lead: `e5:6 a5:2 g5:4 e5:4 | d5:2 e5:2 b4:8 -:4 | c5:6 f5:2 e5:4 c5:4 | b4:2 c5:2 g4:8 -:4
         | a4:6 d5:2 f5:4 e5:4 | c5:4 e5:4 a5:8 | a5:4 g5:4 f5:4 c5:4 | b4:8 g#4:6 -:2
         | a4:4 c5:4 f5:4 a5:4 | g5:6 d5:2 b4:8 | g4:4 b4:4 e5:4 g5:4 | e5:6 d5:2 c5:8
         | f5:6 e5:2 d5:4 a4:4 | g5:6 e5:2 b4:8 | a5:6 g5:2 f5:4 e5:4 | e5:8 d5:4 b4:4`,
    bass: '1...1...8...1... 1...1...5...8...',
    arp: '0.4.2.5.3.4.2.1.',
    drums: [
      [0, 'kick', 'x.......x.......'], [0, 'rim', '....o.......o..o'],
      [1, 'hat', '..x...x...x...x.'], [1, 'snare', '....x.......x...'],
      [2, 'tom', 'x..x..x.x..x..x. x..x..x.x.x.xxxx'], [2, 'kick', '......x...x.....'], [2, 'shaker', 'oooooooooooooooo'],
    ],
  },
  {
    // Four bars of fanfare, then the outro loop: the title theme come home to the major.
    id: 'results', name: 'Everything Back in Place', bpm: 84, bar: 16, swing: 0.06, key: 'D', mode: 'major', borrowed: 'Bb C F', gain: 1, bright: 0.55, introBars: 4,
    chords: 'Bb C Dadd9 Dadd9  Dadd9 A/C# Bm7 Gmaj7 Dadd9 F#m7 Gmaj7 Asus4~A',
    leadVoice: 'warm',
    lead: `d5:3 f5:3 d5:2 f5:4 bb5:4 | g5:3 e5:3 g5:2 c5:2 e5:2 g5:4 | f#5:4 a5:12 | -:16
         | a4:6 d5:2 c#5:4 a4:4 | b4:2 c#5:2 a4:8 -:4 | f#4:6 b4:2 a4:4 f#4:4 | g4:4 b4:4 d5:6 -:2
         | a4:6 d5:2 e5:4 f#5:4 | e5:6 c#5:2 a4:8 | b4:4 d5:4 b4:4 g4:4 | d5:8 c#5:6 -:2`,
    bass: '1.......5...8... 1.....5.1...5...',
    arp: '0.2.4.2.5.4.2.1.',
    drums: [[0, 'kick', 'x.......o.o.....'], [0, 'brush', '....x..o....x...'], [0, 'shaker', 'o.o.o.o.o.o.o.o.'], [1, 'hat', '..x...x...x...x.'], [2, 'snare', '....x.......x...']],
  },
];

/** Other spellings a level might use for its id. */
const ALIAS: Record<string, string> = {
  roof: 'rooftop', rooftops: 'rooftop', harbor: 'harbour', dock: 'harbour', docks: 'harbour', street: 'market', depot: 'warehouse', menu: 'title', win: 'results', outro: 'results',
};
/** Always finds music: an unknown place borrows one of the place tracks, the same one every time. */
export function trackFor(id: string): TrackDef {
  const key = ALIAS[id] ?? id, hit = TRACKS.find((t) => t.id === key);
  if (hit) return hit;
  const places = TRACKS.filter((t) => t.id !== 'title' && t.id !== 'results');
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return places[h % places.length];
}
