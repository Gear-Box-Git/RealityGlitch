import { CHAR_IDS, type CharId } from '../sim/types.ts';
import { LEVELS } from '../sim/levels/index.ts';
import type { MatchSeat, MatchSetup } from './screens/match.ts';
import { SKILLS } from './settings.ts';
import type { BotSkill } from '../bots/bot.ts';
import type { Device } from '../input/input.ts';

const DEVICES: Device[] = [{ kind: 'keys', set: 0 }, { kind: 'keys', set: 1 }, { kind: 'keys', set: 2 }, { kind: 'pad', index: 0 }];
/**
 * `?play=1&level=yard&chars=vex,brick&bots=2&seed=1&seconds=70&speed=8` starts a match at once.
 * `chars` lists the rivals of the people, then `bots` more seats are filled from whoever is left.
 * With four rivals in play the bots are always the last seats, so `bots=4` is a match to watch.
 */
export function deepLink(search: string): { setup: MatchSetup; speed: number } | null {
  const q = new URLSearchParams(search);
  if (q.get('play') !== '1') return null;
  const num = (k: string, or: number, lo: number, hi: number) => { const v = Number(q.get(k) ?? or); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : or; };
  const asked = [...new Set((q.get('chars') ?? 'vex').split(','))].filter((c): c is CharId => (CHAR_IDS as string[]).includes(c));
  const bots = Math.round(num('bots', 3, 0, 4)), n = Math.min(4, Math.max(2, asked.length + bots));
  const chars = [...asked, ...CHAR_IDS.filter((c) => !asked.includes(c))].slice(0, n), people = Math.max(0, Math.min(asked.length, n - bots));
  const skill = SKILLS.includes(q.get('skill') as BotSkill) ? (q.get('skill') as BotSkill) : 'normal';
  const seats: MatchSeat[] = chars.map((char, i) => ({ char, dev: i < people ? DEVICES[i] : null, skill }));
  return {
    setup: { level: LEVELS.find((l) => l.id === q.get('level')) ?? LEVELS[0], seats, seed: num('seed', 1, 0, 2 ** 31), seconds: q.has('seconds') ? num('seconds', 300, 1, 3600) : undefined },
    speed: num('speed', 1, 0.1, 64),
  };
}
