import { CHARS } from '../sim/chars.ts';
import type { World } from '../sim/world.ts';
import { CREAM, GLITCH_LIGHT, INK, PLAYER, TEXT_DIM } from '../render/palette.ts';
import { text } from '../render/font.ts';
import type { Pix } from '../render/pix.ts';

export const HUD_W = 480, HUD_H = 270;
/** Height of the letterbox bars in HUD pixels: (270 - 480*316/640) / 2 rounded out. */
export const BAR = 17;
export const clock = (s: number) => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;

/** Bars, scores, clock and captions. */
export function drawHud(p: Pix, w: World): void {
  p.rect(0, 0, HUD_W, BAR, INK); p.rect(0, HUD_H - BAR, HUD_W, BAR, INK);
  const y = HUD_H - BAR + 5;
  w.players.forEach((q, i) => {
    const x = 8 + i * 62, c = PLAYER[q.char];
    p.rect(x, y, 6, 6, c, q.pinCd > 0 ? 0.35 : 1);
    text(p, `${CHARS[q.char].name} ${q.banked}`, x + 10, y, c);
  });
  const cap = w.pins.length ? 'PIN HOLDING' : w.crashed ? `REALITY FAILING ${clock(w.left)}` : w.active.length ? w.active[w.active.length - 1].def.caption : w.level.caption;
  text(p, cap, HUD_W - 8, y, w.active.length || w.crashed ? GLITCH_LIGHT : TEXT_DIM, { align: 'r' });
  text(p, clock(w.left), HUD_W / 2, 5, CREAM, { align: 'c' });
  if (w.warning) text(p, `${w.warning.caption} IN ${Math.ceil(w.warnT)}`, HUD_W / 2, 24, GLITCH_LIGHT, { align: 'c' });
  if (w.countdown > 0) text(p, String(Math.ceil(w.countdown)), HUD_W / 2, 110, CREAM, { align: 'c', scale: 5 });
}
