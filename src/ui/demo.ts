import { Bot } from '../bots/bot.ts';
import type { Pix } from '../render/pix.ts';
import { Renderer } from '../render/renderer.ts';
import { glitchById } from '../sim/glitches.ts';
import { TICK, noInput, type CharId, type Input, type LevelDef } from '../sim/types.ts';
import { World } from '../sim/world.ts';

export interface Script {
  chars: CharId[];
  seconds: number;
  setup?(w: World): void;
  /** Called every tick; fill in the inputs. Leave it out for bots. */
  play?(w: World, t: number, i: Input[]): void;
}
/** A tiny real match that loops, for the moving pictures in the menus. */
export class Demo {
  world!: World;
  private renderer!: Renderer;
  private bots: Bot[] = [];
  private t = 0;
  private seed = 5;
  constructor(readonly level: LevelDef, readonly script: Script, readonly calm: boolean) { this.reset(); }
  private reset(): void {
    this.t = 0;
    this.world = new World({ level: this.level, players: this.script.chars.map((char) => ({ char, bot: true })), seed: this.seed++, countdown: 0, glitchPool: [] });
    this.script.setup?.(this.world);
    this.bots = this.world.players.map((p) => new Bot(p.id, 'normal'));
    this.renderer = new Renderer(this.world, { reduceFlashing: this.calm });
  }
  tick(): void {
    this.t += TICK;
    if (this.t > this.script.seconds) this.reset();
    const w = this.world;
    let inp: Input[];
    if (this.script.play) { inp = w.players.map(noInput); this.script.play(w, this.t, inp); } else inp = this.bots.map((b) => b.think(w));
    w.step(inp);
    this.renderer.update(TICK, w.drain());
  }
  draw(): Pix { return this.renderer.draw(); }
}
/** All four rivals playing while one glitch rules. */
export const glitchScript = (id: string): Script => ({
  chars: ['vex', 'brick', 'zip', 'null'], seconds: 9,
  setup(w) { w.startGlitch(glitchById(id)); },
});
