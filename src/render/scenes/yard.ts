import { WORLD_H } from '../../sim/types.ts';
import type { Scene } from '../scene.ts';

export const yard: Scene = {
  rim: 0xffe9b8,
  backdrop(p) {
    const bands = [[0, 0x1a4454], [60, 0x255c68], [120, 0x3a7772], [180, 0x5f927e]];
    for (const [y, c] of bands) p.rect(-50, y, 760, WORLD_H - y, c);
    p.disc(470, 170, 34, 0xffefb8);
    for (let i = 0; i < 26; i++) { const h = 60 + ((i * 53) % 70); p.rect(i * 27 - 10, 286 - h, 24, h, i % 3 ? 0x2d625f : 0x3e7b6c); }
  },
  solid(p, s, kind) {
    if (kind === 'liquid') { p.rect(s.x, s.y + 3, s.w, s.h, 0x1a4454); return; }
    p.rect(s.x, s.y, s.w, s.h, 0x0a1c26); p.rect(s.x, s.y, s.w, 2, 0x7fae8c);
  },
};
