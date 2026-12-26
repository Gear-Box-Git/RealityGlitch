import { WORLD_W } from '../types.ts';
import type { World } from '../world.ts';
import type { GlitchDef } from './def.ts';

const TILT_EVERY = 6, FLIP_EVERY = 4, BAND = 160;

/** Slow and fast stripes that creep across the stage. */
function layBands(w: World, age: number): void {
  w.timeBands = [];
  const o = (age * 12) % (BAND * 2);
  for (let i = -2; i * BAND + o < WORLD_W; i++) {
    const x0 = Math.max(0, i * BAND + o), x1 = Math.min(WORLD_W, (i + 1) * BAND + o);
    if (x1 > x0) w.timeBands.push({ x: x0, w: x1 - x0, rate: i % 2 ? 1.55 : 0.5 });
  }
}

/** Glitches that change how things move. */
export const MOTION: GlitchDef[] = [
  { id: 'leak', caption: 'GRAVITY LEAKING', hint: 'EVERYTHING FALLS SLOWLY' },
  { id: 'ice', caption: 'FRICTION LOST', hint: 'NOTHING STOPS SLIDING' },
  { id: 'bounce', caption: 'FLOOR ELASTIC', hint: 'JUMP AS YOU LAND TO FLY, HOLD DOWN TO STAY' },
  { id: 'edges', caption: 'EDGES JOINED', hint: 'LEAVE LEFT, ARRIVE RIGHT' },
  { id: 'mirror', caption: 'CONTROLS MIRRORED', hint: 'LEFT IS RIGHT, RIGHT IS LEFT' },
  {
    id: 'tilt', caption: 'WORLD TILTED', hint: 'EVERYTHING SLIDES DOWNHILL',
    start(w) { w.tilt = w.rng.next() < 0.5 ? -0.01 : 0.01; w.tiltFlipIn = TILT_EVERY; },
    step(w, dt) {
      w.tiltFlipIn -= dt;
      let way = Math.sign(w.tilt) || 1;
      if (w.tiltFlipIn <= 0) { w.tiltFlipIn += TILT_EVERY; way = -way; w.tilt = way * 0.01; w.fx('tilt', way > 0 ? WORLD_W : 0, 158); }
      // Level out as the flip nears, which is the tell.
      const to = way * (w.tiltFlipIn < 0.8 ? Math.max(0.05, w.tiltFlipIn / 0.8) : 1);
      w.tilt += Math.max(-dt * 1.6, Math.min(dt * 1.6, to - w.tilt));
    },
    end(w) { w.tilt = 0; w.tiltFlipIn = Infinity; },
  },
  {
    id: 'time', caption: 'TIME UNEVEN', hint: 'SOME PLACES RUN SLOW, SOME FAST',
    start(w) { layBands(w, 0); },
    step(w) { layBands(w, w.active.find((a) => a.def.id === 'time')?.age ?? 0); },
    end(w) { w.timeBands = []; },
  },
  {
    id: 'magnet', caption: 'RIVALS MAGNETIC', hint: 'PULLED TOGETHER, THEN PUSHED APART',
    start(w) { w.magnetPole = 1; w.magnetFlipIn = FLIP_EVERY; },
    step(w, dt) {
      w.magnetFlipIn -= dt;
      if (w.magnetFlipIn <= 0) { w.magnetFlipIn += FLIP_EVERY; w.magnetPole = w.magnetPole > 0 ? -1 : 1; w.fx('magnet', WORLD_W / 2, 158); }
    },
    end(w) { w.magnetPole = 0; w.magnetFlipIn = Infinity; },
  },
];
