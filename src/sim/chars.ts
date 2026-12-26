import type { CharId } from './types.ts';

export interface CharStats {
  name: string;
  blurb: string;
  run: number; accel: number; airAccel: number; friction: number;
  jump: number; airJumps: number; mass: number; carry: number;
  actName: string; actTime: number; actCd: number;
}

/** Tuning for the four rivals. Speeds in world pixels per second. */
export const CHARS: Record<CharId, CharStats> = {
  vex: { name: 'VEX', blurb: 'THE FAST ONE', run: 182, accel: 1300, airAccel: 900, friction: 1500, jump: 374, airJumps: 0, mass: 1, carry: 1, actName: 'LIGHT DASH', actTime: 0.17, actCd: 1.1 },
  brick: { name: 'BRICK', blurb: 'THE STRONG ONE', run: 132, accel: 800, airAccel: 560, friction: 1100, jump: 362, airJumps: 0, mass: 2.2, carry: 3, actName: 'MACHINE PUNCH', actTime: 0.34, actCd: 1.0 },
  zip: { name: 'ZIP', blurb: 'THE HIGH ONE', run: 170, accel: 560, airAccel: 620, friction: 330, jump: 352, airJumps: 1, mass: 0.9, carry: 2, actName: 'ROCKET FLIP', actTime: 0.3, actCd: 1.8 },
  null: { name: 'NULL', blurb: 'THE STRANGE ONE', run: 146, accel: 760, airAccel: 700, friction: 800, jump: 356, airJumps: 0, mass: 0.8, carry: 2, actName: 'BLINK', actTime: 0.18, actCd: 1.5 },
};
export const BODY_W = 14;
export const BODY_H = 44;
export const GRAVITY = 900;
