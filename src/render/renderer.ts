import { PLAYER } from './palette.ts';
import { Pix } from './pix.ts';
import { carryPoint, drawCharacter, drawPigeon, FigureAnimator } from './characters.ts';
import { liquidAt } from '../sim/physics.ts';
import { sceneFor, type Scene } from './scene.ts';
import { WORLD_H, WORLD_W, type Crate, type Critter, type Echo, type Pin, type SimEvent } from '../sim/types.ts';
import { withCrash } from './scenes/crash.ts';
import type { World } from '../sim/world.ts';
import { Grade } from './fx/grade.ts';
import { Distort } from './fx/distort.ts';
import { Feedback, drawnAt, newAnim, type Anim, type Near } from './fx/feedback.ts';
import { drawEcho, ghost } from './fx/echo.ts';
import { GLITCH_FX, missing, type FxCtx } from './fx/glitchfx.ts';
import { coreTurn, drawBubble, drawCore, drawCrate, drawEdgeArrow, drawMarkers, drawPin, drawSavePoint, type Mark } from './fx/props.ts';

export interface VisualOptions { reduceFlashing: boolean; }
export interface View { x: number; y: number; w: number; h: number; }
/** Things a scene may add without the renderer insisting on them. */
type SceneExtras = Scene & { crate?(p: Pix, c: Crate, t: number): void };

/** How far the world outside slides towards the purple, by number of glitches held. */
const GRADE = [0, 0, 0.82, 0.95];
const FULL: View = { x: 0, y: 0, w: WORLD_W, h: WORLD_H };
const SPR = 224;

/**
 * Draws a World into a full-stage 640x316 buffer. The presenter then shows the camera's part of it.
 *
 *   pass(glitched)  backdrop, terrain, telegraphs under, props, figures, particles
 *   grade           lookup table towards purple
 *   telegraphs over, tearing and scan bars
 *   pass(calm)      the same world untouched, clipped to each Pin
 *   markers         always last, always legible
 */
export class Renderer {
  readonly pix = new Pix(WORLD_W, WORLD_H);
  private anims: Anim[];
  private rigs: FigureAnimator[];
  private scene: SceneExtras & ReturnType<typeof withCrash>;
  private t = 0;
  private grade = new Grade();
  private distort = new Distort(WORLD_W, WORLD_H);
  private feedback: Feedback;
  private echoArt = new WeakMap<Echo, Pix>();
  private pinUp = new WeakMap<Pin, 1 | -1>();
  private held = new Set<string>();
  private scratch = new Pix(SPR, SPR);
  constructor(readonly world: World, public opts: VisualOptions) {
    this.scene = withCrash(sceneFor(world.level), world, () => this.opts.reduceFlashing);
    this.anims = world.players.map(newAnim);
    this.rigs = world.players.map((p) => new FigureAnimator(p.char));
    this.feedback = new Feedback(world, this.scene.rim, this.anims, (i, x, y) => this.snapshot(i, x, y));
    this.warm();
  }
  /** Paint every cached layer and table now, behind the countdown, not on the first Pin or glitch or at the crash. */
  private warm(): void {
    const p = this.pix, w = this.world, sc = this.scene;
    for (const calm of [true, false]) {
      sc.backdrop(p, w, 0, calm);
      if (!calm) this.grade.meter(p);
      for (const s of w.solids) sc.solid(p, s, s.kind, w, 0);
    }
    sc.warm(p);
    this.grade.strength = 1; this.grade.apply(p); this.grade.strength = 0;
  }

  /** Advance animation by one frame. Call once per rendered frame with the sim events since the last. */
  update(dt: number, events: SimEvent[]): void {
    this.t += dt;
    const w = this.world, calm = this.opts.reduceFlashing;
    w.players.forEach((p, i) => {
      const a = this.anims[i];
      // A hard hit freezes the figure for a moment as well as its place.
      if (a.hold <= 0) this.rigs[i].update(dt, p);
      a.spin = this.rigs[i].pose.spin; a.stride = this.rigs[i].pose.stride;
    });
    for (const e of w.echoes) if (!this.echoArt.has(e)) this.echoArt.set(e, ghost(this.snapshot(e.owner, e.x, e.y), 'striped').seal());
    for (const e of events) {
      if (e.type === 'crash') this.distort.hit(1);
      else if (e.type === 'islandfall') this.distort.hit(0.25);
      else if (e.type === 'pin') { const pin = w.pins.find((q) => q.owner === e.p && !this.pinUp.has(q)); if (pin) this.pinUp.set(pin, pin.y < e.y ? -1 : 1); }
    }
    this.feedback.update(dt, events, calm);

    const now = new Set(w.active.map((a) => a.def.id));
    for (const id of now) if (!this.held.has(id)) this.distort.hit(1);
    for (const id of this.held) if (!now.has(id)) this.distort.hit(0.6);
    this.held = now;

    let want = GRADE[Math.min(3, w.active.length)];
    if (w.active.length && w.pins.length) want = 1;
    const g = this.grade, d = want - g.strength;
    g.strength += d * (1 - Math.exp(-dt * (calm ? 1.6 : 9)));
    if (Math.abs(d) < 0.01) g.strength = want;
    this.distort.update(dt, w, w.active.length && w.pins.length ? 1 : Math.max(0, (g.strength - 0.2) * 0.9), calm);
  }

  /** `view` is the part of the stage on show; it only decides who needs an arrow. */
  draw(view: View = FULL): Pix {
    const p = this.pix, w = this.world, calm = this.opts.reduceFlashing;
    p.noClip();
    this.pass(false, () => true);
    this.grade.apply(p);
    this.telegraph('over');
    this.distort.over(p, w, calm);
    for (const pin of w.pins) {
      if (pin.r < 2) continue;
      p.clipDisc(pin.x, pin.y, pin.r);
      this.pass(true, (x, y, r) => Math.abs(x - pin.x) < r + pin.r && Math.abs(y - pin.y) < r + pin.r, pin);
      p.noClip();
      drawBubble(p, pin, w.active.length ? 0xff60c8 : 0x4fb8b4);
    }
    this.markers(view);
    return p;
  }

  private telegraph(layer: 'under' | 'over'): void {
    const w = this.world, calm = this.opts.reduceFlashing;
    for (const a of w.active) {
      const hook = GLITCH_FX[a.def.id]?.[layer];
      if (!hook) continue;
      const c: FxCtx = {
        p: this.pix, w, t: this.t, k: Math.min(1, a.age / 0.4), calm, at: (i) => drawnAt(w.players[i], this.anims[i]),
        figure: (i, x, y, o = {}) => {
          if (!o.ghost) { this.figure(this.pix, i, x, y, 1, o.flip); return; }
          this.pix.blit(ghost(this.alone(i, x, y, o.flip), o.ghost), x - SPR / 2, y - SPR / 2);
        },
      };
      hook(c);
    }
  }

  /** The whole world once. `near` lets a bubble skip what it cannot show. */
  private pass(calm: boolean, near: Near, pin?: Pin): void {
    const p = this.pix, w = this.world, t = this.t, sc = this.scene, still = this.opts.reduceFlashing;
    sc.backdrop(p, w, t, calm);
    this.motes(near);
    if (!calm) this.distort.under(p);
    const swap = !calm && w.isActive('swap');
    for (const s of w.solids) {
      if (s.gone || (!calm && missing(s) > 0) || !near(s.x + s.w / 2, s.y + s.h / 2, Math.max(s.w, s.h) / 2 + 60)) continue;
      sc.solid(p, s, swap && s.mat === 'stone' ? 'liquid' : swap && s.mat === 'water' ? 'solid' : s.kind, w, t);
    }
    if (!calm) this.telegraph('under');
    const sv = w.save;
    if (near(sv.x, sv.y - 20, 45)) drawSavePoint(p, sv.x, sv.y, sv.flash, t, still);
    for (const c of w.crates) if (near(c.x, c.y, c.w)) { if (sc.crate) sc.crate(p, c, t); else drawCrate(p, c); }
    if (!calm) for (const e of w.echoes) { const art = this.echoArt.get(e); if (art) drawEcho(p, art, e); }
    for (const c of w.critters) if (near(c.x, c.y, Math.max(c.w, c.h) * 1.5)) this.pigeon(p, c);
    if (pin) drawPin(p, pin, this.pinUp.get(pin) ?? 1);
    this.feedback.under(p, near);
    for (const c of w.cores) if (near(c.x, c.y, 20)) drawCore(p, c.x, c.y + (c.loose ? 0 : Math.sin(t * 2.4 + c.id) * 2), coreTurn(c, t));
    w.players.forEach((q, i) => {
      if (q.dead > 0) return;
      const at = drawnAt(q, this.anims[i]);
      if (!near(at.x, at.y, 60 * q.scale)) return;
      // Safe after a respawn or a hit: see-through, pulsing unless flashing is reduced.
      const safe = q.invuln > 0 && q.stun <= 0, a = !safe ? 1 : still ? 0.6 : t % 0.16 < 0.08 ? 0.45 : 0.9;
      this.figure(p, i, at.x, at.y, a, false, calm);
      for (let n = 0; n < q.carrying; n++) { const c = carryPoint(this.rigs[i].pose, at.x, at.y, n); drawCore(p, c.x, c.y, t * 2.4 + n * 1.3); }
    });
    this.feedback.over(p, near);
  }

  private figure(dst: Pix, i: number, x: number, y: number, alpha = 1, flip = false, calm = false): void {
    const w = this.world, q = w.players[i], pose = this.rigs[i].pose, live = pose.live!;
    pose.glitched = !calm && w.active.length > 0 && !this.opts.reduceFlashing && (this.t * 0.6 + i) % 1 < 0.12;
    pose.water = q.wet && q.gdir > 0 ? liquidAt(w, q)?.s.y : undefined;
    if (flip) { pose.facing = -pose.facing as 1 | -1; live.turn = -live.turn; }
    drawCharacter(dst, pose, x, y, this.scene.rim, alpha);
    if (flip) { pose.facing = -pose.facing as 1 | -1; live.turn = -live.turn; }
  }
  private pigeon(p: Pix, c: Critter): void {
    const mode = c.state === 'idle' ? 'stand' : c.state === 'flap' || !c.grounded ? 'fly' : c.state;
    const phase = mode === 'walk' ? c.phase / (Math.PI * 2) : this.t * (mode === 'fly' ? 5 : 1.1) + c.id;
    drawPigeon(p, { x: c.x, y: c.y + (c.gdir * c.h) / 2, facing: (c.facing * c.gdir) as 1 | -1, scale: c.scale, phase, mode, rim: this.scene.rim, spin: c.gdir < 0 ? Math.PI : 0 });
  }
  /** Player i drawn alone on the scratch sprite, centred on x,y. Good until the next call. */
  private alone(i: number, x: number, y: number, flip = false): Pix {
    const s = this.scratch;
    s.erase(); s.ox = Math.round(x) - SPR / 2; s.oy = Math.round(y) - SPR / 2;
    this.figure(s, i, Math.round(x), Math.round(y), 1, flip);
    return s;
  }
  /** The same, to keep. */
  private snapshot(i: number, x: number, y: number): Pix {
    const out = new Pix(SPR, SPR);
    out.data.set(this.alone(i, x, y).data);
    return out;
  }
  /** A point `d` beyond the crown of player i's head, whichever way up they are. */
  private above(i: number, d: number): { x: number; y: number } {
    const q = this.world.players[i], a = this.anims[i], at = drawnAt(q, a), l = q.h / 2 + d;
    return { x: at.x + Math.sin(a.spin) * l, y: at.y - Math.cos(a.spin) * l };
  }
  /** Slow specks in the light. */
  private motes(near: Near): void {
    for (let i = 0; i < 26; i++) {
      const u = i * 137.5, x = ((u * 3.1 + this.t * (3 + (i % 5)) + Math.sin(this.t * 0.6 + i) * 6) % (WORLD_W + 20)) - 10, y = (((u * 1.7 - this.t * (2 + (i % 4))) % WORLD_H) + WORLD_H) % WORLD_H;
      if (near(x, y, 2)) this.pix.px(x, y, this.scene.rim, i % 3 ? 0.4 : 0.8);
    }
  }
  private markers(v: View): void {
    const w = this.world, marks: Mark[] = [];
    w.players.forEach((q, i) => {
      if (q.dead > 0) return;
      if (q.x < v.x - 2 || q.x > v.x + v.w + 2 || q.y < v.y - 6 || q.y > v.y + v.h + 6) { drawEdgeArrow(this.pix, q, v); return; }
      const up = Math.cos(this.anims[i].spin) >= 0 ? 1 : -1, at = this.above(i, 8 * Math.sqrt(q.scale) + q.carrying * 11 + (q.carrying ? 5 : 0));
      marks.push({ x: at.x, y: at.y, up, c: PLAYER[q.char], n: q.bot ? 0 : i + 1 });
    });
    drawMarkers(this.pix, marks, v.y, v.y + v.h);
  }
}
