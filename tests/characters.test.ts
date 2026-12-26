import { describe, expect, it } from 'vitest';
import { CHAR_IDS, TICK, type CharId } from '../src/sim/types.ts';
import { carryPoint, drawCharacter, FigureAnimator, handPosition, menuPose, STATES, strideStep, type Actor, type Pose } from '../src/render/characters.ts';
import { Joints } from '../src/render/characters/joints.ts';
import { solve } from '../src/render/characters/poses.ts';
import { Pix } from '../src/render/pix.ts';

const RIM = 0xffeccc;
const actor = (char: CharId, o: Partial<Actor> = {}): Actor => ({ char, x: 200, y: 200, vx: 0, vy: 0, facing: 1, gdir: 1, grounded: true, wall: 0, wet: false, carrying: 0, actT: 0, actX: 1, actY: 0, stun: 0, scale: 1, ...o });
/** Pixels that read as magenta or hot pink: strong red and blue, little green. */
const magenta = (p: Pix) => {
  let n = 0;
  for (const v of p.data) { const r = v & 255, g = (v >> 8) & 255, b = (v >> 16) & 255; if (r > 130 && b > 110 && g < Math.min(r, b) * 0.72) n++; }
  return n;
};
const shot = (q: Pose, bg: number) => { const p = new Pix(240, 240); p.clear(bg); drawCharacter(p, q, 120, 120, RIM); return p; };

describe('characters', () => {
  it('never shows magenta unless glitched', () => {
    for (const c of CHAR_IDS) for (const s of STATES) for (const bg of [0x0c0a14, 0x38a070, 0xd88838]) for (const facing of [1, -1] as const) {
      const q = { ...menuPose(c, s, 0.4, 1.9, facing), act: s === 'act' ? 0.5 : -1, vx: 150 };
      expect(magenta(shot(q, bg)), `${c} ${s}`).toBe(0);
    }
    expect(magenta(shot({ ...menuPose('null', 'idle', 0.4, 1.9), glitched: true }, 0x0c0a14))).toBeGreaterThan(20);
  });
  it('raises a carrying hand over the head and rests the core on it', () => {
    for (const c of CHAR_IDS) for (const scale of [0.5, 1, 1.9]) for (const s of ['idle', 'run', 'jump'] as const) for (const facing of [1, -1] as const) {
      const q = { ...menuPose(c, s, 1, scale, facing), carrying: 1, vx: 150 }, h = handPosition(q, 100, 100), k = carryPoint(q, 100, 100);
      expect(h.y, `${c} ${s} ${scale}`).toBeLessThan(100 - 18 * scale);
      expect(Math.abs(h.x - 100)).toBeLessThan(14 * scale);
      expect(k.y).toBeLessThan(h.y);
      expect(Math.hypot(k.x - h.x, k.y - h.y)).toBeLessThan(9);
    }
  });
  it('mirrors the hand with facing and turns it over with gravity', () => {
    const q = { ...menuPose('brick', 'idle', 1), carrying: 1 }, a = handPosition(q, 0, 0), b = handPosition({ ...q, facing: -1 }, 0, 0), c = handPosition({ ...q, spin: Math.PI }, 0, 0);
    expect(b.x).toBeCloseTo(-a.x); expect(b.y).toBeCloseTo(a.y);
    expect(c.x).toBeCloseTo(a.x); expect(c.y).toBeCloseTo(-a.y);
  });
  it('keeps the planted foot still while running', () => {
    for (const c of ['vex', 'brick'] as const) for (const v of [60, 120, 180]) {
      const j = new Joints(), dist = 0.5, step = strideStep(c, v, 1, dist), px = 0.5 * (c === 'brick' ? 1.07 : 1);
      // From just after contact, before the heel lifts.
      const at = (i: number) => { solve({ ...menuPose(c, 'run', 0), vx: v, stride: 0.05 + step * i }, j); return j.nx * px + dist * i; };
      const x0 = at(0);
      for (let i = 1; i < 12; i++) expect(Math.abs(at(i) - x0), `${c} ${v}`).toBeLessThan(0.05);
    }
  });
  it('lights the right-hand edge whichever way the figure faces', () => {
    for (const facing of [1, -1] as const) {
      const p = new Pix(120, 120); drawCharacter(p, menuPose('brick', 'idle', 0, 1, facing), 60, 60, 0x00ff00);
      let left = 0, right = 0;
      const green = (v: number) => ((v >> 8) & 255) > 180 && (v & 255) < 110;
      for (let y = 60; y < 78; y++) { const row = [...p.data.subarray(y * 120, y * 120 + 120)], xs = row.flatMap((v, x) => (green(v) ? [x] : [])); if (xs.some((x) => x > 60)) right++; if (xs.some((x) => x < 52)) left++; }
      expect(right).toBeGreaterThan(8); expect(left).toBeLessThan(right);
    }
  });
  it('turns over without a jump, even when gravity changes its mind half way or the player looks round', () => {
    const wrap = (a: number) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
    for (const back of [4, 7, 10, 14, 20, 60]) for (const look of [3, 9, 15, 61, 66]) {
      const an = new FigureAnimator('brick'), p = actor('brick', { grounded: false });
      let last = an.update(TICK, p).spin;
      for (let f = 0; f < 140; f++) {
        if (f === 2) p.gdir = -1;
        if (f === 2 + back) p.gdir = 1;
        if (f === look) p.facing = -1;
        const spin = an.update(TICK, p).spin;
        expect(wrap(spin - last), `back ${back} look ${look} frame ${f}`).toBeLessThan(0.3);
        last = spin;
      }
      expect(last).toBe(0);
    }
  });
  it('survives a rough ride without a NaN and leaves the actor alone', () => {
    for (const c of CHAR_IDS) {
      const an = new FigureAnimator(c), p = actor(c), out = new Pix(480, 400);
      for (let f = 0; f < 400; f++) {
        p.vx = Math.sin(f / 20) * 180; p.vy = Math.cos(f / 15) * 400; p.grounded = f % 60 < 25; p.gdir = f % 150 < 75 ? 1 : -1; p.stun = f % 90 < 20 ? 0.2 : 0;
        p.actT = f % 70 < 10 ? 0.15 - (f % 70) * 0.015 : 0; p.scale = 0.5 + (f % 100) * 0.014; p.wet = f % 110 > 90; p.x = 60 + ((f * 7) % 360);
        const before = JSON.stringify(p), q = an.update(TICK, p);
        drawCharacter(out, q, p.x, p.y, RIM);
        expect(JSON.stringify(p)).toBe(before);
        const h = handPosition(q, p.x, p.y);
        expect(Number.isFinite(h.x + h.y + q.spin + (q.live?.scarf?.[17] ?? 0))).toBe(true);
      }
    }
  });
});
