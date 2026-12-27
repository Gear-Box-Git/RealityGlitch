import { noInput, type Input, type Player } from '../sim/types.ts';
import type { World } from '../sim/world.ts';
import { CHARS } from '../sim/chars.ts';
import { Rng } from '../sim/rng.ts';
import { fly, glide, makeKit, pilot, rise, type Flight, type Kit, type Leap } from './arc.ts';
import { Home, Nav, Trip, offX, offY, type Edge, type Ledge, type Start } from './nav.ts';
import { choose, saveSpots, type Goal } from './goals.ts';
import { footing, opening, threat } from './moves.ts';
import { Senses, type Sight } from './senses.ts';
import { NATURES, SKILLS, type BotSkill, type Nature, type Skill } from './traits.ts';

export type { BotSkill } from './traits.ts';

/** A jump, drop or step-off under way. */
interface Flying { how: Leap; to: Ledge; x: number; hold: number | null; edge: Edge | null; since: number; limit: number; left: boolean;
  /** Let go of jump once the feet are this high: just enough to clear a crate. */
  low?: number; }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * Plays one rival. Each tick it follows its route; a few times a second it reconsiders its goal.
 * It has only the World a person sees (a reaction time late) and the six inputs a person has.
 */
export class Bot {
  private rng!: Rng;
  private senses!: Senses;
  private sk: Skill;
  private nature!: Nature;
  private w: World | null = null;
  private kit!: Kit;
  private nav: Nav | null = null;
  private next: Nav | null = null;
  private spare: Nav | null = null;
  private flips = 0; private flippedAt = -99;
  private home: Home | null = null;
  private homeKey = '';
  private goal: Goal | null = null;
  private route: Edge[] = [];
  private leg = 0;
  private fly: Flying | null = null;
  private decideAt = 0;
  private restUntil = 0;
  private slip = 0;
  private sent = noInput();
  private flipAt = -99; private lastDir = 0;
  private backing = 0;
  private strikeAt = 0; private dodgeAt = 0; private flairAt = 0; private pinAt = 0;
  private strikeDir: [number, number] | null = null;
  private fails = new Map<string, { n: number; until: number }>();
  private shun = new Map<string, number>();
  private anchor = { x: 0, y: 0, t: 0 };
  private wild = 0; private wildDir = 1;
  /** Until this tick the plan in hand is seen through: second thoughts are what keep a bot on the spot. */
  private bolt = 0; private boltX = 0;
  /** Ticks spent pushing at something that will not give, and which way that was found to be shut, from where, until when. */
  private shove = 0; private shut = { dir: 0, x: 0, until: 0 };
  /** Ticks spent on the rim of a Pin, and the way out being tried. */
  private rim = 0; private rimDir = 1; private blind = 0;
  private perched = 0;
  private saveAt = { x: 0, y: 0 }; private saveMoved = -9999;
  private goalSince = 0; private hops = 0;
  private sawHits = 0;

  constructor(readonly id: number, readonly skill: BotSkill = 'normal') { this.sk = SKILLS[skill]; }

  private meet(w: World): void {
    const p = w.players[this.id];
    this.w = w;
    this.rng = new Rng((w.cfg.seed * 31 + this.id * 7919 + 17) >>> 0);
    this.senses = new Senses(this.sk.delay);
    this.nature = NATURES[p.char];
    this.nav = null; this.next = this.spare = null; this.home = null; this.goal = null; this.route = []; this.fly = null;
    this.decideAt = w.tick + this.sk.delay + this.rng.int(12);
    this.sent = noInput(); this.fails.clear(); this.shun.clear();
    this.flipAt = -99; this.strikeAt = this.dodgeAt = this.flairAt = this.pinAt = 0;
    this.restUntil = 0; this.wild = 0; this.bolt = 0; this.shove = 0; this.rim = this.blind = 0; this.shut.until = 0; this.sawHits = 0;
    this.anchor = { x: p.x, y: p.y + (p.gdir * p.h) / 2, t: w.tick }; this.saveAt = { x: w.save.x, y: w.save.y }; this.saveMoved = -9999;
  }

  think(w: World): Input {
    if (this.w !== w) this.meet(w);
    const p = w.players[this.id], i = noInput();
    this.senses.update(w, p, this.sent.x * this.senses.mirror);
    this.refresh(w, p);
    if (p.dead > 0 || w.countdown > 0 || p.stun > 0) {
      this.fly = null; this.goal = null; this.route = [];
      this.decideAt = Math.max(this.decideAt, w.tick + 4);
      this.anchor.t = w.tick; this.wild = 0;
      return (this.sent = i);
    }
    if (this.senses.dazed > 0) { this.fly = null; this.decideAt = w.tick; this.route = []; return (this.sent = i); }
    if (!this.nav || (this.flips > 1 && w.tick - this.flippedAt < 40)) {
      // Hanging on the rim of a Pin, where down keeps changing its mind: paddle out sideways.
      // The same goes for having had no map for a while: each slow swing across the rim throws it away again.
      this.blind = this.nav ? 0 : this.blind + 1;
      if (this.flips > 1 || this.blind > 24) this.paddle(w, p, i);
      return (this.sent = this.hands(w, i));
    }
    this.rim = this.blind = 0;
    const k = this.kit;
    const feet = p.y * k.gdir + k.h / 2;
    const here = this.standing(p, feet);
    if (p.stats.hits !== this.sawHits) { this.sawHits = p.stats.hits; for (const q of w.players) if (q.lastHitBy === p.id && q.stun > 0) this.shun.set(`hit${q.id}`, w.tick + 240); }

    if (this.goal && this.lapsed(w, p)) this.decideAt = Math.min(this.decideAt, w.tick + Math.round(this.sk.delay * 0.6));
    if (w.tick >= this.decideAt && !this.fly && !this.resolved(w, p, here)) this.decide(w, p, here, feet);

    this.move(w, p, i, here, feet);
    // A floor that throws people back up lets go of those who crouch into it; through a grating that would be a fall.
    if (this.senses.springy && !i.y && !i.jump && this.settling(p, feet)) i.y = p.gdir;
    this.special(w, p, i, here);
    this.usePin(w, p, i, here);
    this.unstick(w, p, i, here);
    return (this.sent = this.hands(w, i));
  }

  private paddle(w: World, p: Player, i: Input): void {
    if (this.rim === 0) this.rimDir = p.carrying > 0 && Math.abs(w.save.x - p.x) > 20 ? Math.sign(w.save.x - p.x) : this.lastDir || 1;
    // Against a wall, or not free after a while: the other way, and jump at it.
    if (++this.rim % 45 === 0 || (p.wall !== 0 && p.wall === this.rimDir && this.rim > 6)) { this.rimDir = -this.rimDir; this.rim = Math.max(this.rim, 45); }
    // Steering may be backwards on one side of the rim only, so later on push from the calm side and coast across.
    i.x = this.rim < 45 || w.inPin(p.x, p.y) ? this.rimDir : 0;
    if (this.rim > 30 && this.rim % 14 === 0) this.tap(i);
  }

  // ---- knowing the ground ----------------------------------------------
  private refresh(w: World, p: Player): void {
    const s = Math.round(p.scale * 20) / 20, g = this.senses.gravity, sn = this.senses;
    const v = sn.leap(p.scale, false), top = sn.leap(p.scale, true);
    let old = this.nav;
    const settled = p.scale === 1 || Math.abs(p.scale - p.scaleTo) < 0.01;
    if (!this.kit || this.kit.gdir !== p.gdir || (settled && (this.kit.w !== 14 * s || this.kit.g !== 900 * g || this.kit.wrap !== sn.wrap || (v && this.kit.jump !== v) || (top && this.kit.jumpTop !== top)))) {
      this.kit = makeKit(p.char, s, p.gdir, 1, g, v, top, sn.wrap);
      this.next = null;
      // Upside down, the old map is no use at all; but keep it for when the world turns back.
      if (old && old.kit.gdir !== p.gdir) {
        const back = this.spare; this.spare = old; this.nav = old = null; this.home = null;
        if (back && back.kit.gdir === p.gdir && back.kit.w === this.kit.w && back.kit.g === this.kit.g) {
          this.kit = back.kit;
          if (!back.stale(w, back.kit)) this.nav = old = back;
        }
        this.flips = w.tick - this.flippedAt < 45 ? this.flips + 1 : 0; this.flippedAt = w.tick;
        this.fly = null; this.goal = null; this.route = []; this.decideAt = w.tick + (this.nav ? 2 : this.sk.delay);
      }
    }
    // Stood on something the map does not show (a fresh echo, a crate that just settled): draw it again.
    const lost = !!old && this.perched > 3 && old.age(w) > 12;
    if (!this.next && (lost || !old || old.kit !== this.kit || ((w.tick + this.id) % 6 === 0 && old.stale(w, this.kit)))) this.next = Nav.build(w, this.kit, p);
    if (!this.next || !this.next.grow(old ? (lost ? 3 : 1) : 3)) return;
    this.nav = this.next; this.next = null;
    this.home = null;
    if (!old) return;
    // The plan was drawn on the old map. Finish the jump in hand, then look again.
    if (this.fly) {
      const f = this.fly, to = this.nav.at(f.x + offX(f.to), f.to.y + offY(f.to, old.kit), f.to.id, 12);
      if (to && f.how !== 'wrap') { f.x = f.x + offX(f.to) - offX(to); f.to = to; f.edge = null; } else this.fly = null;
    }
    this.route = []; this.leg = 0;
    this.decideAt = w.tick;
  }
  private standing(p: Player, feet: number): Ledge | null {
    const nav = this.nav!;
    if (p.wet && !p.grounded) {
      for (const l of nav.ledges) if (l.swim && p.x > l.x0 + offX(l) - 8 && p.x < l.x1 + offX(l) + 8 && feet > l.y - 2) return l;
      return null;
    }
    return p.grounded ? nav.at(p.x, feet, p.groundId, 6) : null;
  }

  private settling(p: Player, feet: number): boolean {
    const l = this.nav!.under(p.x, feet);
    return !!l && !l.oneway && l.y - feet < 40 && (p.grounded || p.vy * p.gdir > 0) && !(this.fly && l !== this.fly.to);
  }

  // ---- deciding --------------------------------------------------------
  /** Off to somewhere else, with a way there that still holds: no rethinking yet. */
  private resolved(w: World, p: Player, here: Ledge | null): boolean {
    if (this.bolt <= w.tick) return false;
    if (Math.abs(p.x - this.boltX) > 70) { this.bolt = 0; return false; }
    const g = this.goal;
    return !!g && !!here && !here.sinking && !this.lapsed(w, p) && (this.route[this.leg]?.a === here || (g.spot.l === here && Math.abs(g.spot.x + offX(here) - p.x) > 12));
  }
  private lapsed(w: World, p: Player): boolean {
    const g = this.goal!;
    if (g.kind === 'core') return !w.cores.some((c) => c.id === g.id) || p.carrying >= CHARS[p.char].carry;
    if (g.kind === 'bank' || g.kind === 'pin') return p.carrying === 0;
    if (g.kind === 'mug' || g.kind === 'guard') return w.players[g.id].carrying === 0 || w.players[g.id].dead > 0 || w.players[g.id].invuln > 0;
    return g.kind === 'flee' ? false : w.cores.length > 0 && w.tick - this.goalSince > 20;
  }

  private sights(w: World): Sight[] { return w.players.map((q) => this.senses.see(w, q.id)); }

  private decide(w: World, p: Player, here: Ledge | null, feet: number): void {
    const nav = this.nav!;
    this.decideAt = w.tick + this.sk.ponder + this.rng.int(8);
    for (const [key, f] of this.fails) if (f.until < w.tick) this.fails.delete(key);
    const starts: Start[] = here ? [{ l: here, x: p.x - offX(here), t: 0, how: null, aim: 0 }] : this.landings(p, feet);
    if (!starts.length) { this.goal = null; this.route = []; this.decideAt = w.tick + 5; return; }
    const shut = this.shut.until > w.tick && Math.abs(p.x - this.shut.x) < 20 ? this.shut.dir : 0;
    const trip = new Trip(nav, starts, (e) => {
      let c = 0;
      if (shut && e.a === here && (clamp(p.x, e.l0 + offX(e.a), e.l1 + offX(e.a)) - p.x) * shut > 3) c += 8;
      const f = this.fails.get(e.key);
      if (f) c += f.n * 2.5;
      if ((e.how === 'dash' || e.how === 'blink' || e.how === 'flip') && p.actCd > 0.6) c += p.actCd;
      if (e.b.x1 - e.b.x0 < 14) c += 0.25;
      return c;
    });
    const hk = `${Math.round((w.save.x) / 6)},${Math.round(w.save.y / 6)}`;
    if (!this.home || this.homeKey !== hk) { this.home = new Home(nav, saveSpots(w, nav)); this.homeKey = hk; }
    const g = choose({ w, p, nav, trip, home: this.home, skill: this.sk, nature: this.nature, rng: this.rng, sights: this.sights(w), old: this.goal, shun: this.shun, here,
      // On a floor with no grip, or after standing about, changing course costs more than it looks.
      keep: this.bolt > w.tick ? 3 : this.senses.grip < 0.6 || w.active.length > 1 ? 1.8 : 1.3, leave: this.bolt > w.tick, shut });
    if (!g && here && !here.sinking) { this.stroll(w, p, here); return; }
    if (g && (!this.goal || g.kind !== this.goal.kind || g.id !== this.goal.id)) {
      this.goalSince = w.tick; this.hops = 0;
      if (this.goal && w.tick - this.anchor.t < 40 && w.tick > this.restUntil + 80 && this.bolt <= w.tick && this.rng.next() < this.sk.dawdle * this.nature.idle && here) this.restUntil = w.tick + Math.round((w.active.length > 1 ? 0.6 : 1) * this.sk.pause * Math.min(1.2, this.nature.idle) * this.rng.range(0.3, 1));
    }
    this.goal = g; this.route = []; this.leg = 0; this.slip = (this.rng.next() + this.rng.next() - 1) * this.sk.aim;
    const r = g && trip.route(g.spot);
    if (r) {
      this.route = r.edges;
      if (r.start.how) this.fly = { how: r.start.how, to: r.start.l, x: this.onward(p, r.start.l, r.edges[0], g.spot.x, r.start.aim), hold: null, edge: null, since: w.tick, limit: w.tick + 150, left: true };
    } else if (!here) {
      const s = starts[0];
      this.fly = { how: s.how!, to: s.l, x: s.aim, hold: null, edge: null, since: w.tick, limit: w.tick + 150, left: true };
    }
  }

  /**
   * Coming down on a ledge the body is already over: make for the plan's next mark on it, not for the spot below.
   * On an elastic floor there is no other time to do it, as every landing is over in a tick.
   */
  private onward(p: Player, l: Ledge, e: Edge | undefined, goal: number, aim: number): number {
    const x = p.x - offX(l);
    return l.swim || x < l.x0 || x > l.x1 ? aim : clamp(e ? clamp(x, e.l0, e.l1) : goal, l.x0, l.x1);
  }

  /** From mid-air: which ledges can still be made, and by what means. */
  private landings(p: Player, feet: number): Start[] {
    const nav = this.nav!, k = this.kit, out: Start[] = [];
    const tricks: Leap[] = p.char === 'zip' ? ['jump', 'double', 'flip'] : p.char === 'vex' ? ['jump', 'dash'] : p.char === 'null' ? ['jump', 'float', 'blink'] : ['jump'];
    const near = nav.ledges.map((l) => {
      const ox = offX(l), m = Math.min(8, (l.x1 - l.x0) / 2), x = clamp(p.x + p.vx * 0.15, l.x0 + ox + m, l.x1 + ox - m);
      return { l, x, d: Math.abs(x - p.x) + Math.abs(l.y - feet) * 0.6 + (l.y < feet - 6 ? 60 : 0) + (l.sinking ? 90 : 0) };
    }).sort((a, b) => a.d - b.d).slice(0, 7);
    for (const how of tricks) {
      if (how === 'double' && p.airJumps < 1) continue;
      if ((how === 'dash' || how === 'blink') && p.actCd > 0) continue;
      for (const { l, x } of near) {
        if (l.y < feet - 6 && how === 'jump' && p.vy * k.gdir > -60) continue;
        const f: Flight = { x: p.x, y: feet, vx: p.vx, vy: p.vy * k.gdir, wall: 0, airJumps: p.airJumps, ready: p.actCd <= 0, float: p.floatLeft, dash: 0, dx: 0, dy: 0 };
        const t = fly(k, nav.pieces, f, how, { x, y: l.y, hold: null }, l.x0, l.x1);
        if (t > 0) out.push({ l, x: x - offX(l), t: t + (how === 'jump' ? 0 : 0.3), how, aim: x - offX(l) });
      }
      if (out.length) break;
    }
    return out;
  }

  // ---- moving ----------------------------------------------------------
  private get braking(): number { return Math.max(60, this.kit.ground * 0.75 * this.senses.grip); }

  /** Stick for walking to x and stopping there, or running through it. */
  private walk(p: Player, x: number, through: boolean, tol = 4): number {
    const dx = x - p.x, run = CHARS[p.char].run;
    if (through) return Math.abs(dx) < 2 ? 0 : Math.sign(dx);
    if (Math.abs(dx) < tol && Math.abs(p.vx) < 60) return 0;
    const v = glide(dx, this.braking, run) / run;
    return Math.abs(v) > 0.8 ? Math.sign(v) : Math.abs(v) < 0.25 ? 0.25 * Math.sign(v) : v;
  }

  private leap(w: World, how: Leap, to: Ledge, x: number, edge: Edge | null, hold: number | null = null): void {
    this.fly = { how, to, x, hold, edge, since: w.tick, limit: w.tick + Math.round(((edge ? edge.t : 1) + 1.1) * 60), left: false };
    this.backing = 0;
  }
  private tap(i: Input): boolean {
    // A held button has to come up before it can go down again.
    if (this.sent.jump) { i.jump = false; return false; }
    i.jump = true; return true;
  }

  private move(w: World, p: Player, i: Input, here: Ledge | null, feet: number): void {
    const k = this.kit;
    this.perched = p.grounded && !here ? this.perched + 1 : 0;
    if (this.perched > 3) {
      // Do not wait for the new map: step down on the side the plan points to.
      const to = this.fly ? this.fly.x : this.goal ? this.goal.spot.x : 320;
      if (this.perched === 4) this.wildDir = p.x < 40 ? 1 : p.x > 600 ? -1 : Math.sign(to - p.x) || p.facing;
      this.fly = null;
      i.x = this.wildDir;
      if (p.wall === this.wildDir || this.perched % 40 === 39) this.tap(i);
      if (this.perched % 60 === 59) this.wildDir = -this.wildDir;
      this.decideAt = w.tick;
      return;
    }
    if (this.fly) {
      this.inAir(w, p, i, here, feet);
      if (this.fly) return;
      // Just down: if the goal is gone or a rethink is due, that comes before setting off again.
      if (this.goal && this.lapsed(w, p)) this.decideAt = w.tick;
      if (this.decideAt <= w.tick) { i.x = Math.abs(p.vx) > 60 ? Math.sign(p.vx) * 0.6 : 0; return; }
    }
    if (w.tick < this.restUntil) { if (here) i.x = this.walk(p, clamp(p.x, here.x0 + offX(here) + 5, here.x1 + offX(here) - 5), false); return; }
    if (!here) {
      // Bounced, bumped or carried off: stay over the plan's ledge if there is one, else find a landing.
      const e = this.route[this.leg], l = e ? e.a : this.goal?.spot.l;
      if (l && feet <= l.y + offY(l, k) + 4 && l.y - feet < 50 && p.x > l.x0 + offX(l) - 6 && p.x < l.x1 + offX(l) + 6 && !p.wet) {
        i.x = this.walk(p, e ? clamp(p.x, e.l0 + offX(l), e.l1 + offX(l)) : this.goal!.spot.x + offX(l), false);
        if (e && e.how !== 'fall' && e.how !== 'drop' && p.vy * k.gdir > 0 && l.y - feet < 8 && p.x > e.l0 - 3 && p.x < e.l1 + 3 && this.tap(i)) this.takeOff(w, p, e);
        return;
      }
      if (w.tick % 8 === this.id) this.decide(w, p, null, feet);
      if (this.fly) return this.inAir(w, p, i, here, feet);
      this.doomed(p, i, feet);
      return;
    }
    let e = this.route[this.leg];
    if (e && e.a !== here) {
      while (e && e.a !== here && this.leg < this.route.length) e = this.route[++this.leg];
      if (!e && this.goal?.spot.l !== here) { this.route = []; this.decideAt = w.tick; i.x = 0; return; }
    }
    if (e) this.approach(w, p, i, e);
    else if (this.goal && this.goal.spot.l === here) this.arrive(w, p, i, here);
    else if (this.goal) { this.decideAt = w.tick; }
    if (!this.fly && here.swim && p.wall !== 0 && p.wall === Math.sign(i.x)) this.leap(w, 'jump', here, clamp(p.x - offX(here) + p.wall * 45, here.x0, here.x1), null);
    if (!this.fly && !here.swim && Math.abs(i.x) > 0.3) { this.clearCrate(w, p, i, here); this.skip(w, p, i, here); }
  }

  private takeOff(w: World, p: Player, e: Edge): void {
    const ox = offX(e.a), oxb = offX(e.b);
    let x = e.land;
    if (Number.isNaN(x)) {
      const next = this.route[this.leg + 1], want = next ? clamp(p.x - oxb, next.l0, next.l1) : this.goal ? this.goal.spot.x : p.x - oxb;
      x = clamp(want, Math.max(e.l0 + ox - oxb, p.x - oxb - 40), Math.min(e.l1 + ox - oxb, p.x - oxb + 40));
    }
    this.leap(w, e.how, e.b, x + this.slip * 0.6, e, e.hold);
  }

  /** On the ground with a leap to make: get to the mark, then go. */
  private approach(w: World, p: Player, i: Input, e: Edge): void {
    const k = this.kit, ox = offX(e.a);
    const wide = e.l1 - e.l0 > 12;
    let l0 = e.l0 + ox, l1 = e.l1 + ox;
    if (wide) { l0 += 5; l1 -= 5; } else { const s = clamp(this.slip, -4, 4); l0 = Math.max(l0 - 1, l0 + s - 1); l1 = Math.min(l1 + 1, l1 + s + 1); if (l1 < l0) l1 = l0; }
    if (e.how === 'wrap') {
      i.x = e.run;
      if (p.wall === e.run || p.x < 12 || p.x > 628) this.leap(w, 'wrap', e.b, e.land, e);
      return;
    }
    if (e.how === 'fall') {
      const side = e.run;
      i.x = side;
      if ((side < 0 ? p.x < l0 + 6 : p.x > l1 - 6)) this.leap(w, 'fall', e.b, e.land, e);
      return;
    }
    const mark = clamp(p.x + p.vx * 0.05, l0, l1);
    if (e.run) {
      const l = (l0 + l1) / 2, along = (p.x - l) * e.run, v = p.vx * e.run;
      if (this.backing > 0) {
        this.backing--;
        const back = l - e.run * Math.min(44, e.a.x1 - e.a.x0 - 8);
        i.x = this.walk(p, back, false);
        if (Math.abs(p.x - back) < 7) this.backing = 0;
        return;
      }
      if (along > -5 && v < k.run * 0.6) { this.backing = 70; i.x = -e.run; return; }
      i.x = e.run;
      if (along > -2.5) this.go(w, p, i, e);
      return;
    }
    i.x = this.walk(p, wide ? mark : (l0 + l1) / 2, false, 2);
    // Wide marks are taken on the run; narrow ones want a settled stance.
    const slack = wide ? 5 : 2;
    if (p.x >= l0 - slack && p.x <= l1 + slack && (wide || Math.abs(p.vx) < k.run * 0.5)) this.go(w, p, i, e);
  }
  private go(w: World, p: Player, i: Input, e: Edge): void {
    if ((e.how === 'dash' || e.how === 'blink' || e.how === 'flip') && p.actCd > 0.35) { i.x = this.walk(p, (e.l0 + e.l1) / 2 + offX(e.a), false); return; }
    if (e.how === 'drop') { i.y = p.gdir; this.takeOff(w, p, e); return; }
    if (p.wet && !p.grounded) { this.takeOff(w, p, e); return; }
    if (this.tap(i)) this.takeOff(w, p, e);
  }

  private inAir(w: World, p: Player, i: Input, here: Ledge | null, feet: number): void {
    const f = this.fly!, k = this.kit, age = w.tick - f.since;
    // Kicking out of water: press at the surface, let go, and press again on breaking it.
    if (p.wet && !f.left && f.how !== 'fall' && f.how !== 'drop') {
      i.x = this.walk(p, f.hold ?? f.x + offX(f.to), true) * 0.6;
      i.jump = this.sent.jump ? p.vy * k.gdir < -130 : true;
      if (age > 150) this.failed(w, f);
      return;
    }
    if (!f.left && age > 2 && (f.edge ? f.edge.a.swim : f.to.swim) && p.coyote > 0 && !p.grounded) { i.x = this.sent.x; if (this.tap(i)) f.left = true; return; }
    if (f.how === 'wrap') {
      if (Math.abs(p.x - f.x) < 60 || here === f.to && age > 1 && f.to !== f.edge?.a) { f.left = true; f.how = 'fall'; if (here && here !== f.to) this.failed(w, f); }
      else { i.x = f.edge ? f.edge.run : this.lastDir; if (age > 40) this.failed(w, f); return; }
    }
    if (!p.grounded && !p.wet) f.left = true;
    if (f.left && here && age > 3) {
      if (here === f.to) {
        this.fly = null;
        const g = this.goal;
        if (!f.edge && g && g.spot.do !== 'stand' && ++this.hops > 1) { this.shun.set(`air${g.kind}${g.id}`, w.tick + 900); this.hops = 0; this.decideAt = w.tick; }
        if (f.edge) { this.fails.delete(f.edge.key); if (this.route[this.leg] === f.edge) this.leg++; }
        if (this.route.length === 0 || this.leg >= this.route.length) this.decideAt = Math.min(this.decideAt, w.tick + (this.goal?.spot.l === here ? 6 : 1));
      } else this.failed(w, f);
      return;
    }
    if (w.tick > f.limit || (!f.left && age > (f.how === 'drop' ? 30 : 14))) { this.failed(w, f); return; }
    if (f.how === 'fall' && !f.left) { i.x = f.edge ? f.edge.run || Math.sign(f.x - p.x) : Math.sign(p.vx) || 1; return; }
    if (f.how === 'drop' && feet < (f.edge ? f.edge.a.y + offY(f.edge.a, k) : feet - (age > 8 ? 1 : -9)) + 6) i.y = p.gdir;
    const air: Flight = { x: p.x, y: feet, vx: p.vx, vy: p.vy * k.gdir, wall: p.wall, airJumps: p.airJumps, ready: p.actCd <= 0, float: p.floatLeft, dash: 0, dx: 0, dy: 0 };
    const s = pilot(k, air, f.how, { x: f.x + offX(f.to), y: f.to.y + offY(f.to, k), hold: f.hold });
    i.x = s.x;
    if (s.tap && f.left && (f.how !== 'wall' || p.wall !== 0)) this.tap(i);
    // Holding on only ever continues a press: a fresh one just after a bounce would be another jump.
    else i.jump = s.hold && f.how !== 'drop' && (this.sent.jump || p.vy * k.gdir > 0);
    if (f.low !== undefined && feet < f.low) i.jump = false;
    if (s.act && f.left && p.actCd <= 0) { i.act = !this.sent.act; if (s.ax || s.ay) { i.x = s.ax; i.y = s.ay * k.gdir; } }
    // Overshot below with no way back up: look for something else to land on.
    if (f.left && age > 6 && air.vy > 60 && feet > f.to.y + offY(f.to, k) + 10 && f.how !== 'wall') this.failed(w, f);
  }
  private failed(w: World, f: Flying): void {
    if (f.edge) {
      const e = this.fails.get(f.edge.key) ?? { n: 0, until: 0 };
      e.n++; e.until = w.tick + 900; this.fails.set(f.edge.key, e);
    }
    this.fly = null; this.route = []; this.leg = 0; this.decideAt = w.tick;
  }

  /** Nothing below to land on. Do whatever this body can. */
  private doomed(p: Player, i: Input, feet: number): void {
    let to: Ledge | null = null, bd = 1e9;
    for (const l of this.nav!.ledges) {
      const d = Math.max(0, l.x0 - p.x, p.x - l.x1) + Math.max(0, feet - l.y) * 1.5;
      if (d < bd) { bd = d; to = l; }
    }
    if (!to) return;
    const cx = clamp(p.x, to.x0 + 6, to.x1 - 6), dx = cx - p.x;
    i.x = Math.abs(dx) < 3 ? 0 : Math.sign(dx);
    const falling = p.vy * p.gdir > 0;
    if (p.char === 'null') i.jump = true;
    if (falling && p.airJumps > 0) this.tap(i);
    else if (falling && p.char === 'vex' && p.wall) this.tap(i);
    else if (falling && p.actCd <= 0 && p.char !== 'brick' && feet > to.y - 10 && this.sk.foresight > 0.5) { i.act = !this.sent.act; if (i.act) { i.x = Math.sign(dx); i.y = -p.gdir; } }
  }

  /** On the goal's own ledge. */
  private arrive(w: World, p: Player, i: Input, here: Ledge): void {
    const g = this.goal!;
    let x = g.spot.x + offX(here);
    if (g.kind === 'core') { const c = w.cores.find((q) => q.id === g.id); if (c && g.spot.do === 'stand') x = clamp(c.x + c.vx * 0.15, here.x0 + offX(here), here.x1 + offX(here)); }
    if (g.kind === 'mug') {
      const q = this.senses.see(w, g.id);
      // Brick wants room to swing; the rest close in.
      x = clamp(q.x - Math.sign(q.x - p.x) * (p.char === 'brick' ? 26 : 10), here.x0 + offX(here) + 3, here.x1 + offX(here) - 3);
    }
    if (g.kind === 'bank') x = clamp(w.save.x + (p.x < w.save.x ? -6 : 6), here.x0 + offX(here), here.x1 + offX(here));
    const edge = Math.min(p.x - here.x0 - offX(here), here.x1 + offX(here) - p.x) < 40;
    i.x = this.walk(p, x, g.kind === 'core' && g.spot.do === 'stand' && !edge && Math.abs(x - p.x) > 6);
    const there = Math.abs(p.x - x) < 9;
    if (g.spot.do === 'hop' && there) { if (this.tap(i)) this.leap(w, 'jump', here, g.spot.x, null); }
    else if (g.spot.do === 'drop' && there) {
      const u = this.nav!.under(p.x, here.y + 8);
      if (here.oneway && u) { i.y = p.gdir; this.leap(w, 'drop', u, p.x - offX(u), null); } else i.x = p.x > (here.x0 + here.x1) / 2 ? 1 : -1;
    } else if (g.kind === 'lurk' && Math.abs(p.x - x) < 14) {
      // Seen this spot; try another before long.
      if (g.id === 99) this.decideAt = Math.min(this.decideAt, Math.max(w.tick, this.goalSince + 30));
      else if (w.tick - this.goalSince > 25) { this.shun.set(`lurk${g.id}`, w.tick + 400); this.stroll(w, p, here); }
    }
  }

  /** Nothing to do: amble along the ledge rather than stand like a post. */
  private stroll(w: World, p: Player, here: Ledge): void {
    const x = p.x - offX(here), far = here.x1 - x > x - here.x0 ? 1 : -1;
    const to = clamp(x + (this.rng.next() < 0.7 ? far : -far) * this.rng.range(50, 130), here.x0 + 6, here.x1 - 6);
    this.goal = { kind: 'lurk', id: 99, spot: { l: here, x: to, extra: 0, do: 'stand' }, score: 0.02, eta: 1 };
    this.route = []; this.goalSince = w.tick;
    this.decideAt = Math.max(this.decideAt, w.tick + 30);
  }

  /** No grip underfoot: the air has more, so get going with a hop. */
  private skip(w: World, p: Player, i: Input, here: Ledge): void {
    const d = Math.sign(i.x), x = p.x + d * 46;
    if (this.fly || i.jump || this.senses.grip > 0.5 || w.tick - this.anchor.t < 18 || p.vx * d > 70 || p.wall === d) return;
    if (x < here.x0 + offX(here) + 6 || x > here.x1 + offX(here) - 6) return;
    if (this.tap(i)) this.leap(w, 'jump', here, x - offX(here), null);
  }

  private clearCrate(w: World, p: Player, i: Input, here: Ledge): void {
    const k = this.kit, d = Math.sign(i.x), foot = p.y + (p.gdir * p.h) / 2;
    for (const c of w.crates) {
      const ahead = (c.x - p.x) * d - (c.w + p.w) / 2;
      if (ahead < -2 || ahead > 16 || Math.abs(c.y + (p.gdir * c.h) / 2 - foot) > 8 || c.h > rise(k) - 4) continue;
      const g = this.goal;
      if (g && this.route.length <= this.leg && Math.abs(g.spot.x + offX(here) - p.x) < ahead + 4) continue;
      const x = c.x + d * (c.w / 2 + p.w / 2 + 34);
      if (x < here.x0 + offX(here) + 4 || x > here.x1 + offX(here) - 4) {
        // Shoved up against something, with no floor beyond to hop to: leave from here, over the top of it.
        const e = this.route[this.leg];
        if (p.wall !== d) continue;
        if (this.tap(i)) { if (e && e.how !== 'fall' && e.how !== 'drop' && e.how !== 'wrap') this.takeOff(w, p, e); else this.leap(w, 'jump', here, clamp(c.x - offX(here), here.x0, here.x1), null); }
        return;
      }
      // Others may be piled up behind it: clear the tallest, or call this way shut.
      const floor = here.y + offY(here, k);
      let low = floor - c.h;
      for (const q of w.crates) if ((q.x - c.x) * d > -(q.w + c.w) / 2 && (q.x - x) * d < (q.w + p.w) / 2 && q.y * p.gdir + q.h / 2 > low - p.h && q.y * p.gdir - q.h / 2 < low) low = q.y * p.gdir - q.h / 2;
      if (floor - low > rise(k) - 4) { this.shut = { dir: d, x: p.x, until: w.tick + 240 }; this.route = []; this.bolt = 0; this.decideAt = w.tick; return; }
      if (this.tap(i)) { this.leap(w, 'jump', here, x - offX(here), null); this.fly!.low = low; }
      return;
    }
  }

  // ---- the special move and the Pin --------------------------------------
  private special(w: World, p: Player, i: Input, here: Ledge | null): void {
    if (this.strikeDir) {
      const [x, y] = this.strikeDir; this.strikeDir = null;
      if (p.actCd <= 0 && !this.sent.act) { i.act = true; i.x = x; i.y = y; this.fly = null; this.decideAt = w.tick + 12; }
      return;
    }
    if (i.act || p.actT > 0 || (w.tick + this.id) % 3) return;
    const nav = this.nav!;
    let sights: Sight[] | null = null;
    if (p.actCd <= 0 && w.tick >= this.strikeAt) {
      sights = this.sights(w);
      const o = opening(w, p, nav, sights);
      if (o) {
        const busy = this.goal?.kind === 'bank' && this.goal.eta < 1.5 ? 0.5 : 1, keen = this.goal?.kind === 'mug' || this.goal?.kind === 'guard' ? 1.3 : 1;
        if (this.rng.next() < o.worth * this.sk.strike * busy * keen) this.strikeDir = [o.x, o.y];
        this.strikeAt = w.tick + (this.strikeDir ? this.nature.temper : 24);
        if (this.strikeDir) return;
      }
    }
    if (w.tick >= this.dodgeAt && p.carrying > 0) {
      const t = threat(p, sights ?? this.sights(w));
      if (t) {
        this.dodgeAt = w.tick + 45;
        if (this.rng.next() < this.sk.dodge) {
          const away = Math.sign(p.x - t.x) || 1;
          if (p.actCd <= 0 && (p.char === 'null' || p.char === 'vex') && footing(nav, clamp(p.x + away * 90, 10, 630), p.y)) { this.strikeDir = [away, 0]; return; }
          if (here && !here.swim && !this.fly && this.tap(i)) this.leap(w, 'jump', here, clamp(p.x - offX(here) + (i.x || away) * 50, here.x0 + 6, here.x1 - 6), null);
          return;
        }
      }
    }
    // Vex dashes down a clear straight; Null skips part of a long walk.
    if ((p.char === 'vex' || p.char === 'null') && here && !here.swim && !this.fly && p.actCd <= 0 && w.tick >= this.flairAt && Math.abs(i.x) > 0.9) {
      const e = this.route[this.leg], to = (e ? clamp(p.x, e.l0, e.l1) : this.goal ? this.goal.spot.x : p.x) + offX(here), d = Math.sign(i.x);
      const far = (to - p.x) * d, end = p.x + d * 100;
      if (far > (p.char === 'vex' ? 115 : 140) && end > here.x0 + offX(here) + 6 && end < here.x1 + offX(here) - 6 && !w.crates.some((c) => (c.x - p.x) * d > 0 && (c.x - p.x) * d < 110 && Math.abs(c.y - p.y) < 40)) {
        this.flairAt = w.tick + 50;
        if (this.rng.next() < (p.char === 'vex' ? 0.75 : 0.35)) this.strikeDir = [d, 0];
      }
    }
  }

  private usePin(w: World, p: Player, i: Input, here: Ledge | null): void {
    if (p.pinCd > 0 || !w.active.length || w.tick < this.pinAt || w.inPin(p.x, p.y)) return;
    const g = this.goal;
    let use = false;
    if (w.save.x !== this.saveAt.x && Math.hypot(w.save.x - this.saveAt.x, w.save.y - this.saveAt.y) > 40) this.saveMoved = w.tick;
    this.saveAt.x = w.save.x; this.saveAt.y = w.save.y;
    // A Save Point that keeps wandering off is worth holding still.
    if (g?.kind === 'bank' && here && p.carrying > 1 && w.tick - this.saveMoved < 900 && Math.abs(p.x - w.save.x) < 40 && here === g.spot.l) { this.pinAt = w.tick + 200; use = this.rng.next() < this.sk.pin; }
    else if (g?.kind === 'pin' && here && g.spot.l === here && Math.abs(p.x - g.spot.x - offX(here)) < 12) use = true;
    // Falling for good because of the rules of the moment.
    else if (!here && !this.fly && p.carrying > 0 && p.y > 60 && p.vy * p.gdir > 200 && !this.nav!.under(p.x, p.y * p.gdir)) { this.pinAt = w.tick + 60; use = this.rng.next() < this.sk.pin; }
    // Going nowhere with something in hand.
    else if (p.carrying > 0 && this.wild > 0 && w.tick - this.anchor.t > 80) { this.pinAt = w.tick + 120; use = this.rng.next() < this.sk.pin; }
    if (use) { i.pin = !this.sent.pin; this.decideAt = Math.min(this.decideAt, w.tick + this.sk.delay); }
  }

  // ---- getting unstuck ---------------------------------------------------
  private unstick(w: World, p: Player, i: Input, here: Ledge | null): void {
    const a = this.anchor;
    // Up and down on the spot is not getting anywhere, dipping into water on the way included; coming down on another level is.
    const foot = p.grounded || (p.wet && !this.fly) ? p.y + (p.gdir * p.h) / 2 : a.y;
    if (Math.hypot(p.x - a.x, foot - a.y) > 26) { a.x = p.x; a.y = foot; a.t = w.tick; }
    const banking = p.bankT > 0;
    // Up against something that neither moves nor can be hopped, such as a beam at a giant's chest: that way is shut.
    this.shove = here && p.wall !== 0 && p.wall === Math.sign(i.x) && this.wild === 0 ? this.shove + 1 : 0;
    if (this.shove > 16) { this.shove = 0; this.shut = { dir: p.wall, x: p.x, until: w.tick + 240 }; this.fly = null; this.route = []; this.bolt = 0; this.decideAt = w.tick; }
    if (banking || w.tick < this.restUntil) a.t = Math.max(a.t, w.tick - 30);
    const still = w.tick - a.t;
    if (this.wild > 0) {
      this.wild--;
      this.fly = null;
      i.x = this.wildDir;
      if (here && !here.swim) { const ahead = p.x + this.wildDir * 30; if ((ahead < here.x0 + offX(here) || ahead > here.x1 + offX(here)) && !footing(this.nav!, ahead, (here.y + 6) * p.gdir)) this.wildDir = -this.wildDir; }
      // Stood on a grating or an echo with no headroom to jump: down through it is the way out.
      // An echo wants down held for a good moment before it lets go.
      i.y = this.onEcho(w, p) || (this.wild > 18 && here?.oneway && this.nav?.under(p.x, here.y + 8)) ? p.gdir : 0;
      if ((this.wild % 30 === 15 && !i.y) || (p.wet && this.wild % 8 === 0)) this.tap(i); else i.jump = this.sent.jump && p.vy * p.gdir < 0;
      if (this.wild === 0) { this.route = []; this.decideAt = w.tick; }
      return;
    }
    if (still === 55) {
      // Nearly a second without getting anywhere: this plan is not working. Pick somewhere else and mean it.
      const e = this.route[this.leg];
      if (e) { const f = this.fails.get(e.key) ?? { n: 0, until: 0 }; f.n++; f.until = w.tick + 900; this.fails.set(e.key, f); }
      if (this.goal && this.goal.kind !== 'bank') this.shun.set(this.goal.kind + this.goal.id, w.tick + 300);
      this.fly = null; this.route = []; this.decideAt = w.tick;
      this.bolt = w.tick + 110; this.boltX = p.x;
    } else if (still > 100) {
      this.wild = 40; this.wildDir = this.wayOut(p, here);
      // Still here when the scramble is over: time for another plan, not straight into another scramble.
      a.t = w.tick - 10;
    }
  }

  private onEcho(w: World, p: Player): boolean {
    const foot = p.y + (p.gdir * p.h) / 2;
    return w.echoes.some((e) => Math.abs(e.y - (p.gdir * e.h) / 2 - foot) < 8 && Math.abs(e.x - p.x) < (e.w + p.w) / 2);
  }

  /** Which way to scramble: on with any slide, else towards an edge with ground beneath it, else the roomier side. */
  private wayOut(p: Player, here: Ledge | null): 1 | -1 {
    if (Math.abs(p.vx) > 25 && !p.wall) return p.vx > 0 ? 1 : -1;
    if (p.wall) return -p.wall as 1 | -1;
    if (!here) return this.rng.next() < 0.5 ? -1 : 1;
    const l = here.x0 + offX(here), r = here.x1 + offX(here), nav = this.nav!;
    const off = (x: number) => x > 8 && x < 632 && footing(nav, x, (here.y + 6) * p.gdir), a = off(l - 14), b = off(r + 14);
    if (a !== b) return b ? 1 : -1;
    return a === (p.x - l < r - p.x) ? -1 : 1;
  }

  /** Thumbs: no instant reversals, and correct for a stick that has been noticed to be backwards. */
  private hands(w: World, i: Input): Input {
    const d = Math.abs(i.x) > 0.2 ? Math.sign(i.x) : 0;
    if (d && d !== this.lastDir) {
      if (w.tick - this.flipAt < 7 && !i.act) i.x = 0;
      else { this.lastDir = d; this.flipAt = w.tick; }
    }
    i.x *= this.senses.mirror;
    return i;
  }

  /** In a word, for the lab. */
  get mood(): string { return this.wild ? 'wild' : !this.nav ? 'lost' : this.w!.tick < this.restUntil ? 'rest' : `${this.goal?.kind ?? 'none'}${this.route[this.leg] ? `-${this.route[this.leg].how}` : ''}${this.fly ? '^' : ''}`; }

  /** For the lab: what it is up to. */
  describe(): string {
    const e = this.route[this.leg], f = this.fly;
    return `${this.goal ? `${this.goal.kind}${this.goal.id}:${this.goal.spot.do}@${this.goal.spot.x.toFixed(0)}/${this.goal.spot.l.y.toFixed(0)}` : 'none'}${e ? ` leg ${this.leg + 1}/${this.route.length} ${e.how} ${e.key} ${e.l0.toFixed(0)}-${e.l1.toFixed(0)}` : ''}${f ? ` FLY ${f.how} to ${f.x.toFixed(0)}/${f.to.y.toFixed(0)}` : ''}${this.wild ? ' WILD' : ''}`;
  }
}
