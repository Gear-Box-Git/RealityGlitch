import { World, type MatchConfig } from '../sim/world.ts';
import type { CharId, LevelDef } from '../sim/types.ts';
import { Bot, type BotSkill } from './bot.ts';

/** Plays bot matches in Node and measures them. Used by tools/botlab.ts and the tests, not by the game. */
export interface Seat { char: CharId; skill: BotSkill; }
export interface SeatReport extends Seat {
  banked: number; won: number; falls: number; pins: number; hits: number; steals: number; grabs: number; acts: number;
  /** Seconds spent within a stride of one place, hopping on the spot included, and the longest such stay (deaths, stuns and banking apart). */
  idle: number; stuck: number; stuckAt: string;
  /** Quick left-right-left reversals per minute. */
  jitter: number;
}
export interface MatchReport { seed: number; seats: SeatReport[]; microseconds: number; worst: number;
  /** Seconds idle by what the bot thought it was doing. */
  why: Record<string, number>; }
export interface MatchPlan {
  level: LevelDef; seed: number; seats: Seat[]; seconds?: number; glitchPool?: string[];
  trace?: { seat: number; from: number; to: number };
}

export function runMatch(m: MatchPlan): MatchReport {
  const cfg: MatchConfig = { level: m.level, seed: m.seed, seconds: m.seconds, glitchPool: m.glitchPool, players: m.seats.map((s) => ({ char: s.char, bot: true })) };
  const w = new World(cfg), bots = m.seats.map((s, i) => new Bot(i, s.skill));
  const seats: SeatReport[] = m.seats.map((s) => ({ ...s, banked: 0, won: 0, falls: 0, pins: 0, hits: 0, steals: 0, grabs: 0, acts: 0, idle: 0, stuck: 0, stuckAt: '', jitter: 0 }));
  const mark = w.players.map((p) => ({ x: p.x, y: p.y + p.h / 2, t: 0, wet: 0, dir: 0, turn: -99, turns: 0 }));
  const why: Record<string, number> = {};
  let spent = 0, thinks = 0, worst = 0;
  while (!w.over) {
    const t0 = performance.now();
    const inputs = bots.map((b) => b.think(w));
    const dt = performance.now() - t0;
    spent += dt; thinks += bots.length; if (w.tick > 600) worst = Math.max(worst, dt);
    if (m.trace && w.time >= m.trace.from && w.time < m.trace.to && w.tick % 6 === 0) {
      const p = w.players[m.trace.seat];
      console.log(w.time.toFixed(1), `${p.x.toFixed(0)},${p.y.toFixed(0)} v${p.vx.toFixed(0)},${p.vy.toFixed(0)} ${p.grounded ? 'G' : p.wet ? 'W' : '-'} c${p.carrying}`, JSON.stringify(inputs[p.id]), bots[p.id].describe());
    }
    w.step(inputs);
    w.players.forEach((p, i) => {
      const k = mark[i], s = seats[i];
      if (![p.x, p.y, p.vx, p.vy].every(Number.isFinite)) throw new Error(`seed ${m.seed}: a body left the numbers`);
      const d = Math.abs(inputs[i].x) > 0.2 ? Math.sign(inputs[i].x) : 0;
      if (d && d !== k.dir) { if (w.tick - k.turn < 15) k.turns++; k.dir = d; k.turn = w.tick; }
      k.wet = p.wet ? k.wet + 1 : 0;
      const foot = p.grounded || k.wet > 40 ? p.y + (p.gdir * p.h) / 2 : k.y;
      if (w.countdown > 0 || p.dead > 0 || p.stun > 0 || p.bankT > 0 || Math.hypot(p.x - k.x, foot - k.y) > 26) { k.x = p.x; k.y = foot; k.t = 0; return; }
      k.t += 1 / 60;
      if (k.t > 1) { s.idle += 1 / 60; const m = bots[i].mood; why[m] = (why[m] ?? 0) + 1 / 60; }
      if (k.t > s.stuck) { s.stuck = k.t; s.stuckAt = `${w.time.toFixed(0)}s ${p.x.toFixed(0)},${p.y.toFixed(0)} ${w.active.map((a) => a.def.id)} ${bots[i].describe()}`; }
    });
    for (const e of w.drain()) if (e.type === 'act') seats[e.p].acts++;
  }
  const top = w.ranking().filter((r) => r.rank === 1);
  for (const p of w.players) Object.assign(seats[p.id], { banked: p.banked, falls: p.stats.falls, pins: p.stats.pins, hits: p.stats.hits, steals: p.stats.steals, grabs: p.stats.grabs, jitter: mark[p.id].turns / (w.time / 60) });
  for (const r of top) seats[r.player.id].won = 1 / top.length;
  return { seed: m.seed, seats, microseconds: (spent / thinks) * 1000, worst, why };
}

export function report(all: MatchReport[]): string {
  const rows = new Map<string, SeatReport[]>();
  for (const r of all) for (const s of r.seats) { const k = `${s.char}/${s.skill}`; rows.set(k, [...(rows.get(k) ?? []), s]); }
  const avg = (a: SeatReport[], f: (s: SeatReport) => number) => a.reduce((n, s) => n + f(s), 0) / a.length;
  const lines = ['rival/skill     win%  bank  grab  fall  pins  hits steal  acts  idle  stuck jitter/min'];
  for (const [k, a] of [...rows].sort()) {
    lines.push(k.padEnd(14) + [avg(a, (s) => s.won) * 100, avg(a, (s) => s.banked), avg(a, (s) => s.grabs), avg(a, (s) => s.falls), avg(a, (s) => s.pins), avg(a, (s) => s.hits), avg(a, (s) => s.steals), avg(a, (s) => s.acts), avg(a, (s) => s.idle), Math.max(...a.map((s) => s.stuck)), avg(a, (s) => s.jitter)].map((v) => v.toFixed(1).padStart(6)).join(''));
  }
  const sums = all.map((r) => r.seats.reduce((n, s) => n + s.banked, 0)).sort((a, b) => a - b);
  lines.push(`banked per match: mean ${(sums.reduce((a, b) => a + b, 0) / sums.length).toFixed(1)}, range ${sums[0]}..${sums[sums.length - 1]}`);
  lines.push(`think: ${(all.reduce((n, r) => n + r.microseconds, 0) / all.length).toFixed(1)} us mean, ${Math.max(...all.map((r) => r.worst)).toFixed(1)} ms worst tick for all seats`);
  const why: Record<string, number> = {};
  for (const r of all) for (const k in r.why) why[k] = (why[k] ?? 0) + r.why[k] / all.length;
  lines.push(`idle by mood: ${Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')}`);
  for (const r of all) for (const s of r.seats) if (s.stuck > 3) lines.push(`stuck ${s.stuck.toFixed(1)}s seed ${r.seed} ${s.char}: ${s.stuckAt}`);
  return lines.join('\n');
}
