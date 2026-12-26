import type { LevelDef } from '../types.ts';

/**
 * Old Harbour: two stone quays with open water between them and the Save Point aboard the moored boat.
 * Swimming is slow, so the fast road is over the hanging cargo; when stone and water swap, the quays
 * melt and the ice becomes the road. Steps by each wall let swimmers climb out.
 */
export const HARBOUR: LevelDef = {
  id: 'harbour', name: 'OLD HARBOUR', caption: 'OLD HARBOUR',
  solids: [
    { x: -40, y: 286, w: 220, h: 60, kind: 'solid', mat: 'stone' },
    { x: 480, y: 286, w: 200, h: 60, kind: 'solid', mat: 'stone' },
    { x: 180, y: 289, w: 300, h: 60, kind: 'liquid', mat: 'water' },
    { x: 180, y: 297, w: 26, h: 4, kind: 'oneway', mat: 'wood' },
    { x: 454, y: 297, w: 26, h: 4, kind: 'oneway', mat: 'wood' },
    { x: 278, y: 284, w: 104, h: 7, kind: 'oneway', mat: 'wood' },
    { x: 36, y: 222, w: 116, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 508, y: 222, w: 104, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 262, y: 220, w: 136, h: 8, kind: 'oneway', mat: 'wood' },
    { x: 172, y: 158, w: 84, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 410, y: 158, w: 84, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 42, y: 96, w: 100, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 530, y: 96, w: 90, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 280, y: 96, w: 104, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 150, y: -10, w: 340, h: 54, kind: 'solid', mat: 'metal' },
  ],
  spawns: [{ x: 70, y: 286 }, { x: 570, y: 286 }, { x: 140, y: 286 }, { x: 510, y: 286 }],
  save: { x: 330, y: 284 },
  saveAlts: [{ x: 330, y: 220 }, { x: 94, y: 286 }, { x: 560, y: 286 }, { x: 330, y: 96 }],
  coreSpawns: [
    { x: 92, y: 72 }, { x: 575, y: 72 }, { x: 332, y: 74 }, { x: 214, y: 134 }, { x: 452, y: 134 },
    { x: 232, y: 262 }, { x: 428, y: 262 }, { x: 26, y: 262 }, { x: 616, y: 262 },
  ],
  crates: [{ x: 110, y: 277, s: 18 }, { x: 540, y: 279, s: 14 }, { x: 300, y: 211, s: 14 }],
};
