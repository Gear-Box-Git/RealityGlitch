import { WORLD_H, WORLD_W, type Input, type Player, type Vec } from './types.ts';
import type { World } from './world.ts';
import { BODY_H, BODY_W, CHARS } from './chars.ts';
import { CEILING_ID, easeOffCrates, embedded, liquidAt, moveBody, resize, unstick } from './physics.ts';
import { gdirAt, gravityAt, gripAt, magnetOn, slideAt, wrap } from './rules.ts';
import { doubleOf, impact, stomp } from './contact.ts';

const approach = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));
const PIN_COOLDOWN = 25;
/** Seconds after a stun in which nobody can stun you again: time to get clear. */
const MERCY = 0.8;

export function killPlayer(w: World, p: Player): void {
  if (p.dead > 0) return;
  w.events.push({ type: 'fall', x: p.x, y: p.y, p: p.id, n: p.carrying });
  p.stats.falls++;
  // Cores lost down a hole bring the next one forward.
  w.coreTimer += p.carrying;
  p.carrying = 0; p.stun = 0; p.grounded = false; p.groundId = -1;
  p.dead = 1.6;
}

function respawn(w: World, p: Player): void {
  // Only over ground that is there and staying; failing that, by the Save Point, which always has some.
  const under = (s: Vec) => w.solids.find((q) => !q.gone && q.kind !== 'liquid' && q.fallIn === Infinity && q.missing <= 0 && q.missIn === Infinity && s.x > q.x + 8 && s.x < q.x + q.w - 8 && Math.abs(q.y - s.y) < 24);
  const ok = w.level.spawns.filter(under);
  const s = ok.length ? ok[(p.id + p.stats.falls) % ok.length] : { x: w.save.x, y: w.save.y };
  const ground = under(s);
  Object.assign(p, { scale: 1, w: BODY_W, h: BODY_H, wall: 0, wet: false, jumpBuf: 0, jumpHeld: false, downT: 0 });
  Object.assign(p, { x: s.x, y: (ground ? ground.y : s.y) - BODY_H / 2 - 30, vx: 0, vy: 0, dead: 0, invuln: 1.8, stun: 0, actT: 0, gdir: 1 });
  w.events.push({ type: 'respawn', x: p.x, y: p.y, p: p.id });
}

/** Knock a player about. Returns false when they were immune. */
export function hitPlayer(w: World, by: Player | null, p: Player, kx: number, ky: number, stun: number): boolean {
  if (p.dead > 0 || p.invuln > 0) return false;
  const m = CHARS[p.char].mass * Math.sqrt(p.scale);
  p.vx = kx / m; p.vy = ky / Math.sqrt(m);
  p.stun = stun / Math.sqrt(m);
  p.invuln = p.stun + MERCY;
  p.actT = 0; p.grounded = false;
  if (p.carrying) w.dropCores(p, 1);
  if (by) { by.stats.hits++; p.lastHitBy = by.id; }
  w.events.push({ type: 'hit', x: p.x, y: p.y, p: p.id });
  return true;
}

export function stepPlayer(w: World, p: Player, raw: Input, dt: number): void {
  if (p.dead > 0) {
    p.dead -= dt;
    if (p.dead <= 0) respawn(w, p);
    p.prev = { ...raw };
    return;
  }
  const c = CHARS[p.char];
  const mirrored = w.glitchAt('mirror', p.x, p.y);
  const inp = p.stun > 0 ? { ...raw, x: 0, y: 0, jump: false, act: false, pin: false } : mirrored ? { ...raw, x: -raw.x } : raw;
  p.input = inp;
  const pressed = { jump: inp.jump && !p.prev.jump, act: inp.act && !p.prev.act, pin: inp.pin && !p.prev.pin };
  p.prev = { ...inp };
  for (const k of ['actCd', 'pinCd', 'stun', 'invuln', 'coyote', 'jumpBuf'] as const) p[k] = Math.max(0, p[k] - dt);

  // --- size
  const want = w.glitchAt('scale', p.x, p.y) ? p.scaleTo : 1;
  if (p.scale !== want) {
    const next = approach(p.scale, want, dt * 2.4);
    if (resize(w, p, BODY_W * next, BODY_H * next, p.gdir)) p.scale = next;
  }
  const size = Math.sqrt(p.scale);

  // --- gravity
  const gdir = gdirAt(w, p.x, p.y);
  if (gdir !== p.gdir) { p.gdir = gdir; p.grounded = false; p.coyote = 0; }

  // --- liquid
  const liq = p.char === 'zip' ? null : liquidAt(w, p);
  if (liq && !p.wet) w.events.push({ type: 'splash', x: p.x, y: liq.s.y, p: p.id });
  p.wet = !!liq;

  // --- run
  const load = 1 - 0.07 * p.carrying;
  const grip = gripAt(w, p.x, p.y), icy = grip < 1;
  const max = c.run * Math.max(0.85, size) * load * (p.wet ? 0.45 : icy ? 1.15 : 1);
  // Tilt and magnets move the ground speed you settle at; walking against them is slow, never impossible.
  const pull = magnetOn(w, p.id);
  let drift = (slideAt(w, p.x, p.y) * (icy ? 1.5 : 1) + pull.vx) * (p.wet ? 0.5 : 1);
  p.vy += pull.ay * dt * (p.grounded ? 0 : 1);
  if (p.actT <= 0 || p.char === 'zip') {
    if (Math.abs(inp.x) > 0.2 && p.stun <= 0) {
      p.facing = inp.x > 0 ? 1 : -1;
      const turning = p.vx * inp.x < 0;
      if (drift * inp.x < 0) drift = Math.sign(drift) * Math.min(Math.abs(drift), Math.abs(inp.x) * max * 0.55);
      p.vx = approach(p.vx, inp.x * max + drift, (p.grounded ? c.accel * (turning ? 1.6 : 1) * (icy ? 0.3 : 1) : c.airAccel) * dt);
    } else {
      const slow = (p.grounded ? c.friction * grip : c.friction * 0.25 * (icy ? 0.2 : 1));
      p.vx = approach(p.vx, drift, (drift ? Math.max(slow, 420) : slow) * dt);
    }
  }

  // --- jump
  if (p.grounded || p.wet) p.offCeiling = p.grounded && p.gdir < 0 && p.groundId === CEILING_ID;
  if (pressed.jump) p.jumpBuf = 0.12;
  if (p.grounded || p.wet) { p.coyote = 0.09; p.airJumps = c.airJumps; p.floatLeft = 1.5; }
  const canWall = p.char === 'vex' && p.wall !== 0 && !p.grounded;
  p.downT = inp.y * p.gdir > 0.6 ? p.downT + dt : 0;
  const echo = w.glitchAt('echo', p.x, p.y);
  if (echo && pressed.jump && p.downT > 0) {
    // Down and jump: leave a step where you stand, without leaving the ground.
    leaveEcho(w, p); p.jumpBuf = 0;
  } else if (p.jumpBuf > 0 && p.stun <= 0) {
    let kind: 'jump' | 'airjump' | 'walljump' | null = null;
    if (p.coyote > 0) kind = 'jump';
    else if (canWall) { kind = 'walljump'; p.vx = -p.wall * 210; p.facing = -p.wall as 1 | -1; }
    else if (p.airJumps > 0) { kind = 'airjump'; p.airJumps--; }
    if (kind) {
      if (echo) leaveEcho(w, p);
      p.vy = -p.gdir * c.jump * Math.max(1, Math.sqrt(size)) * (kind === 'airjump' ? 0.9 : p.wet ? 1.17 : 1)
        * (kind === 'jump' && w.glitchAt('bounce', p.x, p.y) ? 1.22 : 1)
        // The frame's ceiling is further from the top tier than tiers are from each other.
        * (p.offCeiling ? 1.32 : 1);
      p.jumpBuf = 0; p.coyote = 0; p.grounded = false; p.jumpHeld = true;
      w.events.push({ type: kind, x: p.x, y: p.y + (p.gdir * p.h) / 2, p: p.id });
    }
  }
  // Letting go early gives a short hop.
  if (p.jumpHeld && !inp.jump) { p.jumpHeld = false; if (p.vy * p.gdir < -140) p.vy *= 0.5; }

  // --- special move
  if (pressed.act && p.actCd <= 0 && p.stun <= 0) startAct(w, p, inp);
  if (p.actT > 0) stepAct(w, p, dt);

  // --- pin
  if (pressed.pin && p.pinCd <= 0) { p.pinCd = PIN_COOLDOWN; w.dropPin(p); }

  // --- fall
  if (!(p.char === 'vex' && p.actT > 0)) {
    let g = gravityAt(w, p.x, p.y) * p.gdir;
    const falling = p.vy * p.gdir > 0;
    if (falling) g *= 1.12;
    if (p.char === 'null' && inp.jump && falling && p.floatLeft > 0 && !p.wet) {
      p.floatLeft -= dt;
      p.vy = approach(p.vy, 34 * p.gdir, 1500 * dt);
      g = 0;
    }
    if (liq && p.vy > -90) {
      // Bob at chest height: sink until most of the body is under, then float. Down swims through thin layers.
      const under = liq.depth - p.h * (inp.y > 0.6 && liq.s.h < 40 ? 3 : 0.62);
      if (p.gdir > 0) { p.vy = approach(p.vy, Math.max(-60, Math.min(60, -under * 5)), 1400 * dt); g = 0; }
    }
    if (canWall && falling && inp.x * p.wall > 0) p.vy = approach(p.vy, 70 * p.gdir, 2000 * dt);
    p.vy = Math.max(-520, Math.min(520, p.vy + g * dt));
  }

  // --- move
  const was = p.grounded, fell = p.vy * p.gdir;
  // Echoes need down for their own trick, so there it must be held a little longer to drop through.
  const drop = p.downT > (echo ? 0.3 : 0);
  const r = moveBody(w, p, dt, p.gdir, drop);
  if (unstick(w, p, p.gdir)) w.fx('eject', p.x, p.y, p.id);
  easeOffCrates(w, p);
  hoverOverLiquid(w, p, r);
  p.grounded = r.hitY === p.gdir;
  p.groundId = p.grounded ? r.groundId : -1;
  p.wall = r.hitX;
  if (p.grounded && !was && fell > 120) w.events.push({ type: 'land', x: p.x, y: p.y + (p.gdir * p.h) / 2, p: p.id, n: fell });
  if (p.grounded && !was) impact(w, p, fell);
  if (!p.grounded) stomp(w, p);
  // Elastic floor: every landing throws you back up unless you hold down.
  else if (fell > 90 && p.downT <= 0 && w.glitchAt('bounce', p.x, p.y)) {
    p.vy = -p.gdir * Math.min(430, Math.max(235, fell * 0.86));
    w.fx('bounce', p.x, p.y + (p.gdir * p.h) / 2, p.id);
  }
  if (p.y - p.h / 2 > WORLD_H) wrap(w, p);
  if (p.y - p.h / 2 > WORLD_H + 24 || p.x < -60 || p.x > WORLD_W + 60) { killPlayer(w, p); return; }

  // --- push crates
  for (const cr of w.crates) {
    if (r.hitX && Math.abs(cr.y - p.y) < (cr.h + p.h) / 2 && Math.abs(cr.x - p.x) < (cr.w + p.w) / 2 + 2 && Math.sign(cr.x - p.x) === r.hitX) {
      cr.vx = r.hitX * c.run * 0.5 * Math.min(1.4, c.mass);
    }
  }
  bank(w, p, dt);
}

/** Zip's board rides on top of any liquid. */
function hoverOverLiquid(w: World, p: Player, r: { hitY: number; groundId: number }): void {
  if (p.char !== 'zip' || p.gdir < 0) return;
  const l = liquidAt(w, p);
  // Knocked right under, the board pushes back up.
  if (l && l.depth >= p.h) p.vy = Math.min(p.vy, -160);
  else if (l && p.vy >= 0) { p.y = l.s.y - p.h / 2; p.vy = 0; r.hitY = 1; r.groundId = l.s.id; }
}

function leaveEcho(w: World, p: Player): void {
  w.echoes.push({ x: p.x, y: p.y, w: 26 * p.scale, h: p.h * 0.94, t: 7, owner: p.id, facing: p.facing, char: p.char });
  const mine = w.echoes.filter((e) => e.owner === p.id);
  if (mine.length > 4) w.echoes.splice(w.echoes.indexOf(mine[0]), 1);
  w.events.push({ type: 'echo', x: p.x, y: p.y, p: p.id });
}

function bank(w: World, p: Player, dt: number): void {
  const s = w.save;
  const near = Math.abs(p.x - s.x) < 16 + p.w / 2 && p.y + p.h / 2 > s.y - 44 && p.y - p.h / 2 < s.y + 6;
  if (!near || p.carrying <= 0 || p.stun > 0) { p.bankT = 0; return; }
  p.bankT += dt;
  if (p.bankT > 0.22) {
    p.bankT = 0; p.carrying--; p.banked++; s.flash = 0.6;
    w.events.push({ type: 'bank', x: s.x, y: s.y - 30, p: p.id, n: p.banked });
  }
}

function startAct(w: World, p: Player, inp: Input): void {
  const c = CHARS[p.char];
  p.actT = c.actTime; p.actCd = c.actCd; p.actHit = 0;
  const l = Math.hypot(inp.x, inp.y);
  p.actX = l > 0.3 ? inp.x / l : p.facing;
  p.actY = l > 0.3 ? inp.y / l : 0;
  if (p.char === 'zip') p.vy = -p.gdir * 400;
  if (p.char === 'null') blink(w, p);
  w.events.push({ type: 'act', x: p.x, y: p.y, p: p.id });
}

/** Null steps out of the picture and back in further along, taking a core from anyone in the way. */
function blink(w: World, p: Player): void {
  const x0 = p.x, y0 = p.y, dist = 84;
  for (let d = dist; d >= 12; d -= 6) {
    const b = { ...p, x: Math.max(p.w, Math.min(WORLD_W - p.w, x0 + p.actX * d)), y: Math.max(p.h / 2, y0 + p.actY * d) };
    if (b.y > WORLD_H - 10 || embedded(w, b)) continue;
    p.x = b.x; p.y = b.y; break;
  }
  p.vx = p.actX * 120; p.vy = p.actY * 60; p.grounded = false;
  for (const q of w.players) {
    if (q === p || q.dead > 0 || q.invuln > 0) continue;
    // Distance from the rival to the path of the blink.
    const lx = p.x - x0, ly = p.y - y0, ll = lx * lx + ly * ly || 1;
    const t = Math.max(0, Math.min(1, ((q.x - x0) * lx + (q.y - y0) * ly) / ll));
    if (Math.hypot(q.x - x0 - lx * t, (q.y - y0 - ly * t) * 0.6) > 18 * Math.max(1, q.scale)) continue;
    if (q.carrying > 0 && p.carrying < CHARS.null.carry) { q.carrying--; p.carrying++; p.stats.steals++; }
    hitPlayer(w, p, q, p.actX * 90, -q.gdir * 120, 0.35);
  }
}

function stepAct(w: World, p: Player, dt: number): void {
  p.actT -= dt;
  const c = CHARS[p.char];
  const done = c.actTime - p.actT;
  let hx = 0, hy = 0, rw = 0, rh = 0, kx = 0, ky = 0, stun = 0;
  if (p.char === 'vex') {
    p.vx = p.actX * 430; p.vy = p.actY * 400;
    if (p.actT <= 0) { p.vx *= 0.45; p.vy *= 0.4; }
    hx = p.actX * 14; rw = 22; rh = 26; kx = p.actX * 190; ky = -p.gdir * 170; stun = 0.5;
  } else if (p.char === 'brick') {
    if (done < 0.1) return;
    if (p.grounded) p.vx = approach(p.vx, 0, 700 * dt);
    hx = p.facing * 24; hy = -p.gdir * 2; rw = 24; rh = 22; kx = p.facing * 400; ky = -p.gdir * 240; stun = 0.9;
    for (const cr of w.crates) {
      if (!(p.actHit & (1 << (8 + (cr.id % 20)))) && Math.abs(cr.x - p.x - hx * p.scale) < rw * p.scale + cr.w / 2 && Math.abs(cr.y - p.y) < 34 * p.scale) {
        p.actHit |= 1 << (8 + (cr.id % 20));
        cr.vx = p.facing * 420; cr.vy = -p.gdir * 160; cr.thrownBy = p.id;
        w.events.push({ type: 'crate', x: cr.x, y: cr.y });
      }
    }
  } else if (p.char === 'zip') {
    hy = p.gdir * 26; rw = 24; rh = 24; kx = p.facing * 120; ky = p.gdir * 200; stun = 0.45;
  } else return;
  for (const q of w.players) {
    if (q === p || q.dead > 0 || p.actHit & (1 << q.id)) continue;
    if (Math.abs(q.x - p.x - hx * p.scale) < rw * p.scale + q.w / 2 && Math.abs(q.y - p.y - hy * p.scale) < rh * p.scale + q.h / 2) {
      p.actHit |= 1 << q.id;
      hitPlayer(w, p, q, kx * Math.sqrt(p.scale), ky, stun);
    }
  }
  // Any special move bursts a rival's double for a while.
  for (const q of w.players) {
    const d = q === p ? null : doubleOf(w, q);
    if (d && Math.abs(d.x - p.x - hx * p.scale) < rw * p.scale + q.w / 2 && Math.abs(d.y - p.y - hy * p.scale) < rh * p.scale + q.h / 2) {
      w.doubles[q.id].off = 4; w.fx('pop', d.x, d.y, q.id);
    }
  }
}
