import type { LevelDef } from '../types.ts';

/**
 * Signal Hill: a radio mast in the snow. The Save Point is on the mast's lower deck, so every core has to
 * be carried up; the crow's nest above it is worth the climb. Two meltwater ponds slow the ground route,
 * and freeze over when stone and water swap while the snow turns to slush.
 */
export const TOWER: LevelDef = {
  id: 'tower', name: 'SIGNAL HILL', caption: 'SIGNAL HILL, SNOW',
  solids: [
    { x: 272, y: 246, w: 96, h: 41, kind: 'solid', mat: 'stone' },
    { x: -40, y: 286, w: 138, h: 60, kind: 'solid', mat: 'stone' },
    { x: 98, y: 289, w: 92, h: 60, kind: 'liquid', mat: 'water' },
    { x: 190, y: 286, w: 260, h: 60, kind: 'solid', mat: 'stone' },
    { x: 450, y: 289, w: 92, h: 60, kind: 'liquid', mat: 'water' },
    { x: 542, y: 286, w: 138, h: 60, kind: 'solid', mat: 'stone' },
    { x: 98, y: 297, w: 20, h: 4, kind: 'oneway', mat: 'wood' },
    { x: 170, y: 297, w: 20, h: 4, kind: 'oneway', mat: 'wood' },
    { x: 450, y: 297, w: 20, h: 4, kind: 'oneway', mat: 'wood' },
    { x: 522, y: 297, w: 20, h: 4, kind: 'oneway', mat: 'wood' },
    { x: 246, y: 182, w: 148, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 266, y: 118, w: 108, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 288, y: 54, w: 64, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 34, y: 222, w: 98, h: 8, kind: 'oneway', mat: 'wood' },
    { x: 508, y: 222, w: 98, h: 8, kind: 'oneway', mat: 'wood' },
    { x: 142, y: 158, w: 76, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 422, y: 158, w: 76, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 40, y: 96, w: 88, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 512, y: 96, w: 88, h: 8, kind: 'oneway', mat: 'metal' },
  ],
  spawns: [{ x: 50, y: 286 }, { x: 590, y: 286 }, { x: 226, y: 286 }, { x: 414, y: 286 }],
  save: { x: 320, y: 182 },
  saveAlts: [{ x: 320, y: 118 }, { x: 80, y: 222 }, { x: 560, y: 222 }, { x: 320, y: 246 }],
  coreSpawns: [
    { x: 320, y: 32 }, { x: 82, y: 72 }, { x: 558, y: 72 }, { x: 178, y: 134 }, { x: 462, y: 134 },
    { x: 144, y: 264 }, { x: 496, y: 264 }, { x: 22, y: 262 }, { x: 618, y: 262 }, { x: 250, y: 262 }, { x: 390, y: 262 },
  ],
  crates: [{ x: 70, y: 276, s: 18 }, { x: 570, y: 276, s: 18 }, { x: 290, y: 174, s: 14 }],
};
