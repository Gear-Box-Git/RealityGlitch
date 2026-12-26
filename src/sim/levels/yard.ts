import type { LevelDef } from '../types.ts';

/** Yard 9: the teal rail yard from the artifact. Tiers are 64px apart, which every rival can jump. */
export const YARD: LevelDef = {
  id: 'yard', name: 'YARD 9', caption: 'YARD 9, 18:42',
  solids: [
    { x: -40, y: 286, w: 720, h: 60, kind: 'solid', mat: 'stone' },
    { x: 60, y: 222, w: 120, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 460, y: 222, w: 120, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 220, y: 158, w: 200, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 20, y: 158, w: 90, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 530, y: 158, w: 90, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 130, y: 96, w: 90, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 420, y: 96, w: 90, h: 8, kind: 'oneway', mat: 'metal' },
  ],
  spawns: [{ x: 100, y: 286 }, { x: 540, y: 286 }, { x: 190, y: 286 }, { x: 450, y: 286 }],
  save: { x: 320, y: 286 },
  saveAlts: [{ x: 320, y: 158 }, { x: 80, y: 286 }, { x: 560, y: 286 }],
  coreSpawns: [{ x: 65, y: 135 }, { x: 575, y: 135 }, { x: 175, y: 72 }, { x: 465, y: 72 }, { x: 320, y: 135 }, { x: 40, y: 262 }, { x: 600, y: 262 }],
  crates: [{ x: 230, y: 276, s: 18 }, { x: 410, y: 278, s: 14 }, { x: 90, y: 210, s: 14 }],
};
