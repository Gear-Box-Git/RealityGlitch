import type { LevelDef } from '../types.ts';

/**
 * Market Street: climb the cloth. Stall canopies and awnings lead to the shop roofs, and the
 * billboards and tram-wire arms above are the way down when gravity turns over.
 * The road and two of the roofs are stone; stalls, awnings and the tin roof between them hold.
 */
export const MARKET: LevelDef = {
  id: 'market', name: 'MARKET STREET', caption: 'MARKET STREET',
  solids: [
    { x: -40, y: 286, w: 132, h: 60, kind: 'solid', mat: 'wood' },
    { x: 92, y: 286, w: 456, h: 60, kind: 'solid', mat: 'stone' },
    { x: 548, y: 286, w: 132, h: 60, kind: 'solid', mat: 'wood' },
    // Pallets under the two stalls: a 5px lip that anyone can walk up, or climb out of a molten road.
    { x: 194, y: 281, w: 84, h: 5, kind: 'solid', mat: 'wood' },
    { x: 362, y: 281, w: 84, h: 5, kind: 'solid', mat: 'wood' },
    // Stall canopies and shop awnings.
    { x: 192, y: 226, w: 88, h: 8, kind: 'oneway', mat: 'wood' },
    { x: 360, y: 226, w: 88, h: 8, kind: 'oneway', mat: 'wood' },
    { x: 32, y: 234, w: 100, h: 8, kind: 'oneway', mat: 'wood' },
    { x: 484, y: 234, w: 88, h: 8, kind: 'oneway', mat: 'wood' },
    // Fire-escape balcony, then the roofs.
    { x: 566, y: 192, w: 66, h: 6, kind: 'oneway', mat: 'metal' },
    { x: -20, y: 172, w: 172, h: 8, kind: 'oneway', mat: 'stone' },
    { x: 238, y: 162, w: 164, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 478, y: 150, w: 182, h: 8, kind: 'oneway', mat: 'stone' },
    // Billboards, laundry plank, tram-wire arms.
    { x: 44, y: 108, w: 96, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 506, y: 90, w: 96, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 268, y: 100, w: 104, h: 8, kind: 'oneway', mat: 'wood' },
    { x: 168, y: 46, w: 88, h: 6, kind: 'oneway', mat: 'metal' },
    { x: 384, y: 46, w: 88, h: 6, kind: 'oneway', mat: 'metal' },
  ],
  spawns: [{ x: 60, y: 286 }, { x: 580, y: 286 }, { x: 160, y: 286 }, { x: 480, y: 286 }],
  save: { x: 320, y: 286 },
  saveAlts: [{ x: 320, y: 162 }, { x: 88, y: 172 }, { x: 560, y: 150 }, { x: 40, y: 286 }, { x: 600, y: 286 }],
  coreSpawns: [
    { x: 82, y: 210 }, { x: 24, y: 148 }, { x: 92, y: 84 }, { x: 320, y: 76 }, { x: 288, y: 138 }, { x: 554, y: 66 },
    { x: 622, y: 126 }, { x: 599, y: 168 }, { x: 236, y: 202 }, { x: 404, y: 202 }, { x: 528, y: 210 }, { x: 140, y: 262 },
  ],
  crates: [{ x: 214, y: 273, s: 16 }, { x: 426, y: 274, s: 14 }, { x: 614, y: 277, s: 18 }],
};
