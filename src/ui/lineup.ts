import type { BotSkill } from '../bots/bot.ts';
import { sameDevice, type Device } from '../input/input.ts';
import { CHAR_IDS, type CharId } from '../sim/types.ts';
import { SKILLS } from './settings.ts';

export type Seat =
  | { type: 'human'; dev: Device; char: CharId; ready: boolean }
  | { type: 'bot'; skill: BotSkill; char: CharId }
  | { type: 'closed' };

/** Who sits where. Keeps every rival unique and at least two seats in play. */
export class Lineup {
  seats: Seat[];
  constructor(public skill: BotSkill = 'normal') { this.seats = CHAR_IDS.map((char) => ({ type: 'bot', skill, char })); }
  seatOf(d: Device): number { return this.seats.findIndex((s) => s.type === 'human' && sameDevice(s.dev, d)); }
  get humans(): number { return this.seats.filter((s) => s.type === 'human').length; }
  get playing(): number { return this.seats.filter((s) => s.type !== 'closed').length; }
  get allReady(): boolean { return this.humans > 0 && this.playing > 1 && this.seats.every((s) => s.type !== 'human' || s.ready); }
  private free(): CharId { return CHAR_IDS.find((c) => !this.seats.some((s) => s.type !== 'closed' && s.char === c))!; }

  /** Take a seat, or the first without a person in it. Returns the seat, or -1 when full or already in. */
  join(dev: Device, at = this.seats.findIndex((s) => s.type !== 'human')): number {
    const i = at;
    if (this.seatOf(dev) >= 0 || i < 0 || this.seats[i].type === 'human') return -1;
    const s = this.seats[i];
    this.seats[i] = { type: 'human', dev, char: s.type === 'closed' ? this.free() : s.char, ready: false };
    return i;
  }
  leave(i: number): void {
    const s = this.seats[i];
    if (s.type === 'human') this.seats[i] = { type: 'bot', skill: this.skill, char: s.char };
  }
  /** Next rival for a seat. People never lose their pick; a bot swaps. */
  cycle(i: number, d: 1 | -1): void {
    const s = this.seats[i];
    if (s.type === 'closed') return;
    for (let n = 1; n < CHAR_IDS.length; n++) {
      const c = CHAR_IDS[(CHAR_IDS.indexOf(s.char) + d * n + CHAR_IDS.length * n) % CHAR_IDS.length];
      const other = this.seats.find((q, j) => j !== i && q.type !== 'closed' && q.char === c);
      if (other?.type === 'human') continue;
      if (other?.type === 'bot') other.char = s.char;
      s.char = c;
      return;
    }
  }
  /** Easy, normal, hard, closed, and round again. */
  cycleEmpty(i: number, d: 1 | -1 = 1): void {
    const s = this.seats[i];
    if (s.type === 'human') return;
    const n = SKILLS.length + 1, at = s.type === 'closed' ? SKILLS.length : SKILLS.indexOf(s.skill);
    let to = (at + d + n) % n;
    if (to === SKILLS.length && this.playing <= 2) to = (to + d + n) % n;
    this.seats[i] = to === SKILLS.length ? { type: 'closed' } : { type: 'bot', skill: SKILLS[to], char: s.type === 'closed' ? this.free() : s.char };
  }
  unready(): void { for (const s of this.seats) if (s.type === 'human') s.ready = false; }
}
