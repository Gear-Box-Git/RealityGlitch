/** Rules about rivals touching each other. */
import { WORLD_W, type Player } from './types.ts';
import type { World } from './world.ts';
import { CHARS } from './chars.ts';
import { hitPlayer } from './player.ts';

const feet = (p: Player) => p.y + (p.gdir * p.h) / 2;

export function stepContacts(w: World, dt: number): void {
  for (const p of w.players) p.tagCd = Math.max(0, p.tagCd - dt);
  if (w.isActive('tag')) ownershipLost(w);
  if (w.isActive('copy')) moveDoubles(w, dt);
}

/** Ownership lost: a touch moves one core from whoever holds more to whoever holds fewer. */
function ownershipLost(w: World): void {
  const ok = (p: Player) => p.dead <= 0 && p.stun <= 0 && p.invuln <= 0 && p.tagCd <= 0 && w.glitchAt('tag', p.x, p.y);
  for (const a of w.players) {
    for (const b of w.players) {
      if (b.id <= a.id || !ok(a) || !ok(b) || Math.abs(a.x - b.x) > (a.w + b.w) / 2 + 3 || Math.abs(a.y - b.y) > (a.h + b.h) / 2 - 4) continue;
      const speed = (p: Player) => Math.abs(p.vx) + Math.abs(p.vy);
      // Level on cores: the one moving faster is the one doing the touching.
      const from = a.carrying !== b.carrying ? (a.carrying > b.carrying ? a : b) : speed(a) > speed(b) ? b : a;
      const to = from === a ? b : a;
      if (!from.carrying || to.carrying >= CHARS[to.char].carry) continue;
      from.carrying--; to.carrying++; to.stats.steals++;
      from.tagCd = to.tagCd = 1;
      w.fx('tag', to.x, to.y, to.id);
    }
  }
}

/** Copy error: doubles are pure mirror images, so walls never hold them. */
function moveDoubles(w: World, dt: number): void {
  for (const d of w.doubles) {
    const p = w.players[d.owner];
    d.x = WORLD_W - p.x; d.y = p.y; d.facing = -p.facing as 1 | -1;
    d.off = Math.max(0, d.off - dt);
  }
}
export function doubleOf(w: World, p: Player): { x: number; y: number } | null {
  const d = w.doubles[p.id];
  return d && d.off <= 0 && p.dead <= 0 && w.glitchAt('copy', p.x, p.y) && !w.inPin(d.x, d.y) ? d : null;
}

/** Heads sprung: coming down on a rival's head bounces you and knocks a core out of them. */
export function stomp(w: World, p: Player): boolean {
  if (p.vy * p.gdir < 70 || p.stun > 0 || !w.glitchAt('stomp', p.x, p.y)) return false;
  for (const q of w.players) {
    if (q === p || q.dead > 0 || !w.glitchAt('stomp', q.x, q.y)) continue;
    const over = (feet(p) - (q.y - p.gdir * q.h * 0.5)) * p.gdir;
    if (over < -2 || over > 13 || Math.abs(p.x - q.x) > (p.w + q.w) / 2 + 1) continue;
    p.vy = -p.gdir * 400; p.airJumps = CHARS[p.char].airJumps; p.jumpHeld = false;
    hitPlayer(w, p, q, Math.sign(q.x - p.x || 1) * 60, p.gdir * 120, 0.35);
    w.fx('stomp', q.x, q.y - p.gdir * q.h * 0.5, q.id);
    return true;
  }
  return false;
}

/** Impact error: a landing throws everyone who stands nearby. */
export function impact(w: World, p: Player, speed: number): void {
  if (speed < 190 || !w.glitchAt('impact', p.x, p.y)) return;
  const reach = 50 + speed * 0.1 * Math.sqrt(p.scale), up = Math.min(330, 130 + speed * 0.5);
  w.fx('impact', p.x, feet(p), p.id);
  for (const q of w.players) {
    if (q === p || q.dead > 0 || !q.grounded || !w.glitchAt('impact', q.x, q.y)) continue;
    if (Math.abs(q.x - p.x) > reach + q.w / 2 || Math.abs(feet(q) - feet(p)) > 24) continue;
    const m = Math.sqrt(CHARS[q.char].mass);
    q.vy = (-q.gdir * up) / m; q.vx += (Math.sign(q.x - p.x || 1) * 170) / m;
    q.grounded = false; q.coyote = 0; q.jumpHeld = false;
    // Only a fall from high up shakes a core loose.
    if (speed > 430 && q.invuln <= 0) w.dropCores(q, 1);
  }
  for (const c of [...w.crates, ...w.cores]) {
    if (c.grounded && Math.abs(c.x - p.x) < reach && Math.abs(c.y - feet(p)) < 24 && w.glitchAt('impact', c.x, c.y)) c.vy = -p.gdir * up * 0.7;
  }
}
