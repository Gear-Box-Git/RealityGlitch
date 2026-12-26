/** Shared simulation types. The sim never touches the DOM, audio or wall-clock time. */
export const TICK = 1 / 60;
export const WORLD_W = 640;
export const WORLD_H = 316;
export const MATCH_SECONDS = 300;
export const CRASH_SECONDS = 60;
export const GLITCH_EVERY = 20;
export const GLITCH_WARNING = 3;
export const PIN_SECONDS = 5;

export type CharId = 'vex' | 'brick' | 'zip' | 'null';
export const CHAR_IDS: CharId[] = ['vex', 'brick', 'zip', 'null'];

export interface Input {
  x: number; // -1..1
  y: number; // -1 up .. 1 down (screen space)
  jump: boolean;
  act: boolean;
  pin: boolean;
}
export const noInput = (): Input => ({ x: 0, y: 0, jump: false, act: false, pin: false });

export type SolidKind = 'solid' | 'oneway' | 'liquid';
/** Stone and water trade places under the solid/liquid swap; metal and wood never change. */
export type Material = 'stone' | 'water' | 'metal' | 'wood';

export interface SolidDef { x: number; y: number; w: number; h: number; kind: SolidKind; mat: Material; }
export interface Solid extends SolidDef {
  id: number;
  vx: number; vy: number;
  /** Rest position, used by bobbing islands. */
  hx: number; hy: number;
  island: boolean;
  /** Seconds until this island drops; Infinity means it never does. */
  fallIn: number;
  gone: boolean;
}

export interface Vec { x: number; y: number; }

export interface LevelDef {
  id: string;
  name: string;
  /** Caption shown in the lower bar, as in the artifact. */
  caption: string;
  solids: SolidDef[];
  /** Feet positions. */
  spawns: Vec[];
  /** Save Point feet position, then the places it can wander to when it is lost. */
  save: Vec;
  saveAlts: Vec[];
  coreSpawns: Vec[];
  crates: { x: number; y: number; s: number }[];
}

export interface Body { x: number; y: number; w: number; h: number; vx: number; vy: number; }

export interface Player extends Body {
  id: number;
  char: CharId;
  bot: boolean;
  facing: 1 | -1;
  /** Gravity sign this player currently feels: 1 down, -1 up. */
  gdir: 1 | -1;
  grounded: boolean;
  groundId: number;
  wall: -1 | 0 | 1;
  wet: boolean;
  coyote: number;
  jumpBuf: number;
  jumpHeld: boolean;
  airJumps: number;
  floatLeft: number;
  carrying: number;
  /** >0 while the special move is active. */
  actT: number;
  actCd: number;
  actX: number; actY: number;
  actHit: number;
  pinCd: number;
  stun: number;
  invuln: number;
  /** >0 while waiting to respawn. */
  dead: number;
  /** Size multiplier now, and where it is heading. */
  scale: number;
  scaleTo: number;
  banked: number;
  bankT: number;
  lastHitBy: number;
  prev: Input;
  input: Input;
  stats: { grabs: number; hits: number; falls: number; pins: number; steals: number };
}

export interface Core { id: number; x: number; y: number; vx: number; vy: number; loose: boolean; age: number; lock: number; spawn: number; }
export interface Crate extends Body { id: number; s: number; scale: number; angle: number; grounded: boolean; }
export interface Pin { x: number; y: number; r: number; t: number; owner: number; }
export interface Echo { x: number; y: number; w: number; h: number; t: number; owner: number; facing: 1 | -1; char: CharId; }
export interface SavePoint { x: number; y: number; solidId: number; flash: number; }

export type SimEvent =
  | { type: 'jump' | 'land' | 'grab' | 'bank' | 'act' | 'hit' | 'fall' | 'respawn' | 'pin' | 'splash' | 'echo' | 'airjump' | 'walljump' | 'step'; x: number; y: number; p: number; n?: number }
  | { type: 'warn' | 'glitch' | 'unglitch'; id: string }
  | { type: 'pinend' | 'corespawn' | 'islandcrack' | 'islandfall' | 'islandrise' | 'crate' | 'fx'; x: number; y: number; id?: string }
  | { type: 'crash' | 'over' | 'start' }
  | { type: 'count'; n: number };
