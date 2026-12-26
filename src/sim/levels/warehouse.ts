import type { LevelDef } from '../types.ts';

/**
 * Loading Bay: a tall hall with the Save Point on the steel dock in the middle and crate stairs on both
 * sides. The racks climb outwards and the catwalk brings you back, so routes loop. When the concrete turns
 * to liquid, the drain gratings in the floor and the wooden crates are the way out.
 */
export const WAREHOUSE: LevelDef = {
  id: 'warehouse', name: 'WAREHOUSE 4', caption: 'LOADING BAY',
  solids: [
    { x: -40, y: 286, w: 720, h: 60, kind: 'solid', mat: 'stone' },
    { x: 262, y: 254, w: 116, h: 32, kind: 'solid', mat: 'metal' },
    { x: 226, y: 266, w: 22, h: 20, kind: 'solid', mat: 'wood' },
    { x: 392, y: 266, w: 22, h: 20, kind: 'solid', mat: 'wood' },
    { x: 162, y: 260, w: 28, h: 26, kind: 'solid', mat: 'wood' },
    { x: 450, y: 260, w: 28, h: 26, kind: 'solid', mat: 'wood' },
    { x: 190, y: 293, w: 36, h: 4, kind: 'oneway', mat: 'metal' },
    { x: 414, y: 293, w: 36, h: 4, kind: 'oneway', mat: 'metal' },
    { x: 60, y: 293, w: 102, h: 4, kind: 'oneway', mat: 'metal' },
    { x: 478, y: 293, w: 102, h: 4, kind: 'oneway', mat: 'metal' },
    { x: 18, y: 222, w: 104, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 518, y: 222, w: 104, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 268, y: 192, w: 104, h: 8, kind: 'oneway', mat: 'wood' },
    { x: 150, y: 160, w: 92, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 398, y: 160, w: 92, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 210, y: 98, w: 220, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 38, y: 98, w: 84, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 518, y: 98, w: 84, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 128, y: -10, w: 76, h: 56, kind: 'solid', mat: 'metal' },
    { x: 436, y: -10, w: 76, h: 56, kind: 'solid', mat: 'metal' },
  ],
  spawns: [{ x: 60, y: 286 }, { x: 580, y: 286 }, { x: 140, y: 286 }, { x: 500, y: 286 }],
  save: { x: 320, y: 254 },
  saveAlts: [{ x: 320, y: 98 }, { x: 70, y: 222 }, { x: 570, y: 222 }, { x: 320, y: 192 }],
  coreSpawns: [
    { x: 80, y: 74 }, { x: 560, y: 74 }, { x: 320, y: 74 }, { x: 180, y: 136 }, { x: 460, y: 136 },
    { x: 28, y: 262 }, { x: 612, y: 262 }, { x: 320, y: 168 }, { x: 176, y: 236 }, { x: 464, y: 236 },
  ],
  crates: [{ x: 90, y: 276, s: 20 }, { x: 520, y: 277, s: 18 }, { x: 60, y: 214, s: 16 }, { x: 580, y: 214, s: 16 }],
};
