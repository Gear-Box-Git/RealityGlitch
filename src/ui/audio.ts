import type { SimEvent } from '../sim/types.ts';
import type { World } from '../sim/world.ts';

export type Track = 'title' | 'yard' | 'market' | 'rooftop' | 'harbour' | 'warehouse' | 'tower' | 'results';
export const LEVEL_TRACKS: readonly string[] = ['yard', 'market', 'rooftop', 'harbour', 'warehouse', 'tower'];
export type UiSound = 'move' | 'ok' | 'back' | 'start' | 'error';

/** Everything the front end needs from the audio engine. */
export interface AudioPort {
  /** Follows the reduce-flashing option. */
  reduce?: boolean;
  unlock(): void;
  setVolumes(v: { master: number; music: number; sfx: number }): void;
  playMusic(track: Track | null): void;
  handle(events: SimEvent[], world: World): void;
  update(world: World | null, dt: number): void;
  ui(kind: UiSound): void;
  suspend(): void;
  resume(): void;
}
const nothing = () => {};
export const SILENT: AudioPort = { unlock: nothing, setVolumes: nothing, playMusic: nothing, handle: nothing, update: nothing, ui: nothing, suspend: nothing, resume: nothing };
