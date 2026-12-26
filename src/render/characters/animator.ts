import type { CharId, Player } from '../../sim/types.ts';
import { CHARS } from '../../sim/chars.ts';
import { copy, ease, Joints } from './joints.ts';
import { effort, solve, stateOf, strideStep, type FigureState, type Live, type Pose } from './poses.ts';
import { scarfAnchor, SCARF_NODES } from './draw.ts';

/** The parts of a Player the animation needs, so menus can drive a figure without a World. */
export type Actor = Pick<Player, 'char' | 'x' | 'y' | 'vx' | 'vy' | 'facing' | 'gdir' | 'grounded' | 'wall' | 'wet' | 'carrying' | 'actT' | 'actX' | 'actY' | 'stun' | 'scale'>;

/** Seconds of follow-through after the sim's part of each special ends. */
const FOLLOW: Record<CharId, number> = { vex: 0.2, brick: 0.26, zip: 0.24, null: 0.16 };
const LAND = 0.24;
const TAU = Math.PI * 2;
const sign = (v: number) => (v < 0 ? -1 : 1);

/**
 * One figure's memory: stride, blending between states, cloth, turns, and moves that outlast the
 * sim's version of them. Reads the actor, never writes to it.
 */
export class FigureAnimator {
  /** Reused every frame. Valid until the next update. */
  readonly pose: Pose;
  private readonly live: Live;
  private readonly from = new Joints();
  private readonly want = new Joints();
  private state: FigureState = 'idle';
  private fade = 0; private fadeLen = 1;
  private t = 0;
  private spin = 0; private spinV = 0; private over = 1;
  private act = -1;
  private wasAct = 0;
  private air = 0; private fell = 0;
  private landed = LAND;
  private skid = 0;
  private roll = 0;
  private sway = 0; private swayV = 0; private rise = 0;
  private px = NaN; private py = NaN;
  private readonly old = new Float64Array(SCARF_NODES * 2);
  private readonly tie = { x: 0, y: 0, len: 3 };
  constructor(readonly char: CharId) {
    const scarf = char === 'vex' ? new Float64Array(SCARF_NODES * 2) : null;
    this.live = { j: new Joints(), turn: 1, scarf, x: 0, y: 0, ghostX: 0, ghostY: 0, ghost: 1 };
    this.pose = { char, facing: 1, spin: 0, scale: 1, vx: 0, vy: 0, grounded: true, wet: false, wall: 0, stride: 0, carrying: 0, act: -1, actX: 1, actY: 0, stun: 0, t: 0, live: this.live };
  }

  /** Advance by one rendered frame. `force` holds a state for menus and the results screen. */
  update(dt: number, p: Actor, force?: FigureState): Pose {
    const q = this.pose, l = this.live, first = Number.isNaN(this.px);
    dt = Math.min(dt, 0.05);
    this.t += dt;
    const jump = first ? 0 : Math.hypot(p.x - this.px, p.y - this.py), warped = jump > 40;
    if (warped && this.char === 'null' && p.actT > 0) { l.ghostX = this.px; l.ghostY = this.py; l.ghost = 0; }
    l.ghost = Math.min(1, l.ghost + dt / 0.3);

    q.facing = p.facing; q.scale = p.scale; q.vx = p.vx * p.facing; q.vy = p.vy * p.gdir;
    q.grounded = p.grounded; q.wet = p.wet; q.wall = p.wall; q.carrying = p.carrying; q.stun = p.stun; q.t = this.t; q.state = force;

    // --- how long in the air, how hard the landing
    if (p.grounded) { if (this.air > 0.09 && this.fell > 130) this.landed = 0; this.air = 0; this.fell = 0; } else { this.air += dt; this.fell = Math.max(this.fell * 0.9, q.vy); }
    this.landed += dt;

    // --- special move, with its follow-through
    const len = CHARS[this.char].actTime;
    if (p.actT > 0 && (this.act < 0 || p.actT > this.wasAct)) { this.act = 0; q.actX = p.actX * p.facing; q.actY = p.actY * p.gdir; }
    this.wasAct = p.actT;
    if (this.act >= 0) {
      this.act = p.actT > 0 ? Math.max(this.act, Math.min(1, 1 - p.actT / len)) : Math.max(1, this.act) + dt / FOLLOW[this.char];
      if (this.act >= 2 || p.stun > 0) this.act = -1;
    }
    q.act = this.act;

    // --- stride by distance, skids against the direction of travel
    if (force === 'menuRun') q.stride += strideStep(this.char, 175, 1, 175 * dt);
    else if (p.grounded) q.stride += sign(q.vx) * strideStep(this.char, p.vx, p.scale, p.vx * dt);
    if (q.stride > TAU * 64 || q.stride < 0) q.stride = ((q.stride % TAU) + TAU) % TAU;
    if (p.grounded && q.vx < -45) this.skid = 0.09; else this.skid = Math.max(0, this.skid - dt);

    // --- gravity spin: a lively spring with one small overshoot
    const goal = p.gdir < 0 ? Math.PI : 0;
    if (first) this.spin = goal;
    // Which way round is settled on the way out of rest. Changing it later, or when gravity
    // flips back half way, would throw the figure to the mirror image of its angle.
    if (this.spin === 0 || this.spin === Math.PI) this.over = goal === 0 ? -p.facing : p.facing;
    this.spinV += ((goal - this.spin) * 110 - this.spinV * 17) * dt;
    this.spin += this.spinV * dt;
    if (Math.abs(this.spin - goal) < 0.01 && Math.abs(this.spinV) < 0.2) { this.spin = goal; this.spinV = 0; }
    // Always tip over forwards.
    q.spin = this.spin === goal ? goal : this.spin * this.over;

    // --- pick a state and cross-fade into it
    const s = force ?? this.pick(q, goal);
    if (s !== this.state) {
      copy(this.from, l.j); this.from.roll = 0;
      // Turning a page on the run cycle takes longer than snapping into a punch.
      this.fadeLen = s === 'act' ? 0.035 : s === 'hit' ? 0.07 : s === 'land' ? 0.08 : this.state === 'land' || s === 'idle' ? 0.16 : 0.11;
      this.fade = first ? 0 : this.fadeLen;
      this.state = s;
    }
    q.state = s; q.k = this.landed / LAND;
    solve(q, this.want);
    this.fade = Math.max(0, this.fade - dt);
    copy(l.j, this.want);
    if (this.fade > 0) { const u = this.fade / this.fadeLen, e = u * u * (3 - 2 * u); ease(l.j, this.from, e); l.j.roll = this.want.roll; }

    // --- knocked about: roll with the blow, then come back the short way
    if (s === 'hit' && !p.grounded) this.roll += (q.vx * 0.05 + sign(q.vx) * 3) * dt;
    else {
      this.roll -= Math.round(this.roll / TAU) * TAU;
      // No faster than the blow itself spun them, or the limbs jump.
      const back = this.roll * (1 - Math.exp(-dt * 14)), most = 13 * dt;
      this.roll -= Math.max(-most, Math.min(most, back));
    }
    l.j.roll += this.roll;

    // --- cloth on a spring
    this.swayV += ((l.j.sway - this.sway) * 140 - this.swayV * 13) * dt;
    this.sway += this.swayV * dt;
    this.rise += (l.j.rise - this.rise) * (1 - Math.exp(-dt * 12));
    l.j.sway = this.sway; l.j.rise = this.rise;

    // --- turn: through the middle in a few frames
    if (first) l.turn = p.facing;
    if (l.turn !== p.facing) {
      l.turn += Math.sign(p.facing - l.turn) * dt * 26;
      if (Math.abs(l.turn) > 1 || first) l.turn = p.facing;
      else if (Math.abs(l.turn) < 0.4) l.turn = 0.4 * p.facing;
    }
    if (l.scarf) this.cloth(dt, p, first || warped);
    this.px = l.x = p.x; this.py = l.y = p.y;
    return q;
  }

  private pick(q: Pose, goal: number): FigureState {
    if (q.stun <= 0 && q.act < 0 && !q.wet && !q.grounded && Math.abs(this.spin - goal) > 0.5) return 'tumble';
    // A step off a kerb is not a fall.
    if (!q.grounded && q.stun <= 0 && q.act < 0 && !q.wet && this.air < 0.05 && q.vy >= 0) return this.state === 'run' || this.state === 'idle' ? this.state : 'fall';
    const s = stateOf(q);
    if (s === 'run' && this.skid > 0) return 'skid';
    if ((s === 'idle' || (s === 'run' && effort(q.vx, q.scale) < 0.35)) && this.landed < LAND) return 'land';
    return s;
  }

  /** Vex's scarf: a rope of light nodes dragged through the air, with a breeze from ahead. */
  private cloth(dt: number, p: Actor, fresh: boolean): void {
    const n = this.live.scarf!, o = this.old, tie = this.tie, t = this.t, k = p.scale;
    scarfAnchor(this.pose, this.live.j, this.live.turn, p.x, p.y, tie);
    if (fresh) for (let i = 0; i < SCARF_NODES; i++) { n[i * 2] = o[i * 2] = tie.x - p.facing * tie.len * i * 0.8; n[i * 2 + 1] = o[i * 2 + 1] = tie.y + p.gdir * tie.len * i * 0.6; }
    const steps = 2, h = dt / steps, drag = Math.exp(-h * 9), sx = n[0], sy = n[1];
    for (let s = 1; s <= steps; s++) {
      n[0] = sx + ((tie.x - sx) * s) / steps; n[1] = sy + ((tie.y - sy) * s) / steps;
      const wx = -p.facing * (30 + 10 * Math.sin(t * 1.7)) * k;
      for (let i = 1; i < SCARF_NODES; i++) {
        const a = i * 2, x = n[a], y = n[a + 1], flap = Math.sin(t * 15 - i * 0.9) * (14 + Math.min(60, Math.abs(p.vx) * 0.32)) * (0.4 + i * 0.12) * k;
        const vx = (x - o[a]) * drag + wx * (1 - drag) * h, vy = (y - o[a + 1]) * drag + flap * (1 - drag) * h;
        o[a] = x; o[a + 1] = y;
        n[a] = x + vx; n[a + 1] = y + vy + 230 * k * p.gdir * h * h;
      }
      for (let r = 0; r < 4; r++) for (let i = 1; i < SCARF_NODES; i++) {
        const a = i * 2, dx = n[a] - n[a - 2], dy = n[a + 1] - n[a - 1], d = Math.hypot(dx, dy) || 1, f = (d - tie.len) / d;
        if (i === 1) { n[a] -= dx * f; n[a + 1] -= dy * f; } else { n[a - 2] += dx * f * 0.4; n[a - 1] += dy * f * 0.4; n[a] -= dx * f * 0.6; n[a + 1] -= dy * f * 0.6; }
      }
    }
  }
}
