import { describe, expect, it } from 'vitest';
import { World } from '../src/sim/world.ts';
import { LEVELS } from '../src/sim/levels/index.ts';
import { CHAR_IDS } from '../src/sim/types.ts';
import { Bot } from '../src/bots/bot.ts';

const play = (seed: number) => {
  const w = new World({ level: LEVELS[0], players: CHAR_IDS.map((char) => ({ char, bot: true })), seed });
  const bots = w.players.map((p) => new Bot(p.id));
  let n = 0;
  while (!w.over && n++ < 60 * 400) {
    w.step(bots.map((b) => b.think(w)));
    for (const p of w.players) if (![p.x, p.y, p.vx, p.vy].every(Number.isFinite)) throw new Error('NaN');
    w.drain();
  }
  return w;
};
describe('match', { timeout: 60_000 }, () => {
  it('plays a five minute match to the end with cores banked', () => {
    const w = play(1);
    expect(w.over).toBe(true);
    expect(w.crashed).toBe(true);
    expect(w.players.reduce((n, p) => n + p.banked, 0)).toBeGreaterThan(5);
  });
  it('is deterministic for a seed', () => {
    expect(play(7).players.map((p) => [p.banked, p.x])).toEqual(play(7).players.map((p) => [p.banked, p.x]));
  });
});
