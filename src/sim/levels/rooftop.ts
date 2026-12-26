import type { LevelDef } from '../types.ts';

/**
 * Rooftops at dusk: four roofs with nothing between them. Miss a jump and you are gone.
 * Each roof is half stone and half deck, and the pool on the last one is water: a swap
 * melts the roofs and freezes the pool.
 */
export const ROOFTOP: LevelDef = {
  id: 'rooftop', name: 'ROOFTOPS', caption: 'ROOFTOPS, DUSK',
  solids: [
    { x: -40, y: 262, w: 124, h: 84, kind: 'solid', mat: 'stone' },
    { x: 84, y: 262, w: 44, h: 84, kind: 'solid', mat: 'wood' },
    { x: 172, y: 286, w: 112, h: 60, kind: 'solid', mat: 'stone' },
    { x: 284, y: 286, w: 88, h: 60, kind: 'solid', mat: 'metal' },
    { x: 420, y: 254, w: 100, h: 92, kind: 'solid', mat: 'stone' },
    { x: 556, y: 286, w: 48, h: 60, kind: 'solid', mat: 'wood' },
    { x: 604, y: 290, w: 76, h: 56, kind: 'liquid', mat: 'water' },
    // Stair hut.
    { x: 464, y: 206, w: 56, h: 48, kind: 'solid', mat: 'metal' },
    // Aerial, laundry deck, lift housing, billboard walk, water tower.
    { x: 26, y: 198, w: 84, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 40, y: 134, w: 64, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 196, y: 222, w: 94, h: 8, kind: 'oneway', mat: 'wood' },
    { x: 130, y: 160, w: 70, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 320, y: 168, w: 104, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 548, y: 222, w: 92, h: 8, kind: 'oneway', mat: 'wood' },
    { x: 564, y: 158, w: 62, h: 8, kind: 'oneway', mat: 'wood' },
    { x: 214, y: 108, w: 86, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 452, y: 108, w: 90, h: 8, kind: 'oneway', mat: 'metal' },
    // Survey drone holding station: the step down from an upside-down sky.
    { x: 332, y: 52, w: 70, h: 8, kind: 'oneway', mat: 'metal' },
  ],
  spawns: [{ x: 60, y: 262 }, { x: 580, y: 286 }, { x: 200, y: 286 }, { x: 440, y: 254 }],
  save: { x: 316, y: 286 },
  saveAlts: [{ x: 372, y: 168 }, { x: 60, y: 262 }, { x: 68, y: 198 }, { x: 243, y: 222 }, { x: 594, y: 222 }],
  coreSpawns: [
    { x: 68, y: 174 }, { x: 72, y: 110 }, { x: 165, y: 136 }, { x: 243, y: 198 }, { x: 257, y: 84 }, { x: 367, y: 30 },
    { x: 372, y: 144 }, { x: 492, y: 182 }, { x: 497, y: 84 }, { x: 595, y: 134 }, { x: 620, y: 198 }, { x: 624, y: 268 },
  ],
  crates: [{ x: 28, y: 253, s: 18 }, { x: 352, y: 279, s: 14 }, { x: 226, y: 214, s: 16 }],
};
