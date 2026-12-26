import { describe, expect, it } from 'vitest';
import { World } from '../src/sim/world.ts';
import { LEVELS } from '../src/sim/levels/index.ts';
import { CHAR_IDS } from '../src/sim/types.ts';
import { explore } from './explore.ts';

const missing = (all: readonly unknown[], got: Set<number>) => all.map((_, i) => i).filter((i) => !got.has(i));

describe.each(LEVELS.filter((l) => ['harbour', 'warehouse', 'tower'].includes(l.id)))('$id', { timeout: 30000 }, (level) => {
  it.each(CHAR_IDS)('lets %s reach every core and the Save Point both ways up', (char) => {
    for (const gravity of [1, -1] as const) for (const from of [level.spawns[0], level.spawns[1]]) {
      const w = new World({ level, players: CHAR_IDS.map((c) => ({ char: c, bot: true })), seed: 1 });
      const f = explore(w, char, from, gravity, level.coreSpawns);
      expect({ gravity, save: f.save, missing: missing(level.coreSpawns, f.cores) }).toEqual({ gravity, save: true, missing: [] });
    }
  });
});
