import type { LevelDef, Solid } from '../sim/types.ts';
import type { World } from '../sim/world.ts';
import type { Pix } from './pix.ts';
import { yard } from './scenes/yard.ts';
import { harbour } from './scenes/harbour.ts';
import { warehouse } from './scenes/warehouse.ts';
import { tower } from './scenes/tower.ts';

/** One place: its light, its backdrop and the look of its terrain. */
export interface Scene {
  rim: number;
  /** Fill the current clip of `p` with sky, distance and mid-ground. `calm` is the daytime version seen inside a Pin. */
  backdrop(p: Pix, w: World, t: number, calm: boolean): void;
  /** Draw one solid as it is right now ('solid' | 'oneway' | 'liquid'). */
  solid(p: Pix, s: Solid, kind: Solid['kind'], w: World, t: number): void;
}

const SCENES: Record<string, Scene> = { yard, harbour, warehouse, tower };
export const sceneFor = (l: LevelDef): Scene => SCENES[l.id] ?? yard;
