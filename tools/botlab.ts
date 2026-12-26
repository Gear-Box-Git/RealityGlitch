/**
 * Measures bots over many seeded matches.
 *   npm run botlab -- seeds=20 level=yard skills=normal chars=vex,brick,zip,null glitch=gravity,swap secs=300
 * `skills` may list one per seat (hard,easy,easy,easy); seats rotate with the seed. `trace=<seat>` prints what a bot is up to.
 */
import { LEVELS } from '../src/sim/levels/index.ts';
import { CHAR_IDS, type CharId } from '../src/sim/types.ts';
import type { BotSkill } from '../src/bots/bot.ts';
import { report, runMatch, type MatchReport } from '../src/bots/lab.ts';

const arg = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
const seeds = Number(arg.seeds ?? 12), from = Number(arg.from ?? 1);
const level = LEVELS.find((l) => l.id === (arg.level ?? 'yard')) ?? LEVELS[0];
const chars = (arg.chars ? arg.chars.split(',') : CHAR_IDS) as CharId[];
const skills = (arg.skills ?? 'normal').split(',') as BotSkill[];
const out: MatchReport[] = [];
for (let s = from; s < from + seeds; s++) {
  const r = skills.length > 1 ? s % chars.length : 0;
  out.push(runMatch({
    level, seed: s, seconds: arg.secs ? Number(arg.secs) : undefined,
    glitchPool: arg.glitch !== undefined ? arg.glitch.split(',').filter(Boolean) : undefined,
    seats: chars.map((char, i) => ({ char, skill: skills[(i + r) % chars.length % skills.length] })),
    trace: arg.trace ? { seat: Number(arg.trace), from: Number(arg.at ?? 0), to: Number(arg.to ?? 20) } : undefined,
  }));
}
console.log(report(out));
