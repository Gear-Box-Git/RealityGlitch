import { TICK } from '../sim/types.ts';

/**
 * Turns uneven frame times into whole 60 Hz ticks. Frame times within a hair of a multiple of a
 * tick are snapped to it, so a 60 Hz display gets exactly one tick a frame instead of 0, 2, 1.
 */
export class FixedStep {
  private acc = 0;
  private last: number | null = null;
  constructor(public speed = 1, private readonly longest = 0.25) {}
  /** Ticks to run for a frame at `now` milliseconds. */
  ticks(now: number): number {
    if (this.last === null) { this.last = now; return 0; }
    let dt = Math.max(0, (now - this.last) / 1000);
    this.last = now;
    // Anything longer was a stall or a sleeping tab: slow down rather than spiral.
    dt = Math.min(dt, this.longest);
    const n = Math.round(dt / TICK);
    // The snapped-off remainder is under 2% of a tick.
    if (n > 0 && Math.abs(dt - n * TICK) < 0.0003) dt = n * TICK;
    this.acc += dt * this.speed;
    const k = Math.floor(this.acc / TICK + 1e-9);
    this.acc = Math.max(0, this.acc - k * TICK);
    return k;
  }
  /** Forget the time spent away. */
  reset(): void { this.last = null; this.acc = 0; }
}

/** Largest 16:9 picture, in whole device pixels, centred. Snaps to a whole multiple of 480x270 when that costs little size. */
export function fit(w: number, h: number): { x: number; y: number; w: number; h: number; scale: number } {
  let k = Math.min(w / 480, h / 270);
  const whole = Math.floor(k);
  if (whole >= 1 && whole / k > 0.94) k = whole;
  const cw = Math.max(1, Math.round(480 * k)), ch = Math.max(1, Math.round(270 * k));
  return { x: Math.floor((w - cw) / 2), y: Math.floor((h - ch) / 2), w: cw, h: ch, scale: k };
}
