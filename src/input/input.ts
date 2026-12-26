import { noInput, type Input } from '../sim/types.ts';

/** Where a player's input comes from. */
export type Device = { kind: 'keys'; set: number } | { kind: 'pad'; index: number };

const KEYSETS = [
  { l: 'KeyA', r: 'KeyD', u: 'KeyW', d: 'KeyS', jump: 'Space', act: 'KeyF', pin: 'KeyG' },
  { l: 'ArrowLeft', r: 'ArrowRight', u: 'ArrowUp', d: 'ArrowDown', jump: 'Enter', act: 'ShiftRight', pin: 'Slash' },
];
export class InputHub {
  private down = new Set<string>();
  attach(t: Window): void {
    t.addEventListener('keydown', (e) => { this.down.add(e.code); if (/Arrow|Space|Slash|Enter/.test(e.code)) e.preventDefault(); });
    t.addEventListener('keyup', (e) => this.down.delete(e.code));
    t.addEventListener('blur', () => this.down.clear());
  }
  key(code: string): boolean { return this.down.has(code); }
  read(d: Device): Input {
    const i = noInput();
    if (d.kind === 'keys') {
      const k = KEYSETS[d.set], on = (c: string) => this.down.has(c);
      i.x = Number(on(k.r)) - Number(on(k.l)); i.y = Number(on(k.d)) - Number(on(k.u));
      i.jump = on(k.jump) || on(k.u); i.act = on(k.act); i.pin = on(k.pin);
      return i;
    }
    const g = navigator.getGamepads?.()[d.index];
    if (!g) return i;
    const b = (n: number) => !!g.buttons[n]?.pressed, dz = (v: number) => (Math.abs(v) < 0.3 ? 0 : v);
    i.x = dz(g.axes[0] ?? 0) || Number(b(15)) - Number(b(14)); i.y = dz(g.axes[1] ?? 0) || Number(b(13)) - Number(b(12));
    i.jump = b(0); i.act = b(2) || b(1); i.pin = b(3) || b(5);
    return i;
  }
}
