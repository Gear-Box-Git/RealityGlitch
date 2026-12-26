import type { LevelDef } from '../types.ts';

/**
 * Yard 9: a rail yard under a gantry crane. Containers and a boxcar are the stairs, the crane's
 * hanging load is the crow's nest, and its girder is the floor when gravity turns over.
 * The ballast is stone; the turntable in the middle is steel, so a swap leaves one dry stage.
 */
export const YARD: LevelDef = {
  id: 'yard', name: 'YARD 9', caption: 'YARD 9, 18:42',
  solids: [
    { x: -40, y: 286, w: 254, h: 60, kind: 'solid', mat: 'stone' },
    { x: 214, y: 286, w: 212, h: 60, kind: 'solid', mat: 'metal' },
    { x: 426, y: 286, w: 254, h: 60, kind: 'solid', mat: 'stone' },
    // Crane girder.
    { x: -40, y: 0, w: 720, h: 24, kind: 'oneway', mat: 'metal' },
    // Container stack, boxcar, and the crane's load (one-way, so nobody is stuck above the Save Point).
    { x: -22, y: 254, w: 110, h: 32, kind: 'solid', mat: 'metal' },
    { x: -22, y: 222, w: 82, h: 32, kind: 'solid', mat: 'metal' },
    { x: 532, y: 238, w: 128, h: 48, kind: 'solid', mat: 'metal' },
    { x: 284, y: 56, w: 72, h: 32, kind: 'oneway', mat: 'metal' },
    // Catwalks.
    { x: 118, y: 222, w: 108, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 414, y: 222, w: 92, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 232, y: 160, w: 176, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 62, y: 158, w: 128, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 446, y: 174, w: 120, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 138, y: 96, w: 86, h: 8, kind: 'oneway', mat: 'metal' },
    { x: 424, y: 112, w: 84, h: 8, kind: 'oneway', mat: 'metal' },
  ],
  spawns: [{ x: 112, y: 286 }, { x: 512, y: 286 }, { x: 236, y: 286 }, { x: 404, y: 286 }],
  save: { x: 320, y: 286 },
  saveAlts: [{ x: 320, y: 160 }, { x: 100, y: 158 }, { x: 520, y: 174 }, { x: 172, y: 222 }, { x: 460, y: 222 }],
  coreSpawns: [
    { x: 30, y: 198 }, { x: 594, y: 214 }, { x: 100, y: 134 }, { x: 520, y: 150 }, { x: 181, y: 72 }, { x: 466, y: 88 },
    { x: 320, y: 36 }, { x: 320, y: 136 }, { x: 172, y: 262 }, { x: 460, y: 262 },
  ],
  crates: [{ x: 252, y: 277, s: 18 }, { x: 384, y: 279, s: 14 }, { x: 146, y: 215, s: 14 }],
};
