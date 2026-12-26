import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Pix } from '../src/render/pix.ts';

const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const chunk = (t: string, d: Buffer) => {
  const b = Buffer.concat([Buffer.from(t), d]);
  let c = 0xffffffff;
  for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8);
  const o = Buffer.alloc(8 + b.length); o.writeUInt32BE(d.length, 0); b.copy(o, 4); o.writeUInt32BE((c ^ 0xffffffff) >>> 0, 4 + b.length);
  return o;
};
/** Save buffers as one PNG contact sheet, scaled up with hard pixels. */
export function savePng(path: string, frames: Pix[], cols = 1, scale = 2): void {
  const fw = frames[0].w * scale, fh = frames[0].h * scale, W = fw * cols, H = fh * Math.ceil(frames.length / cols);
  const raw = Buffer.alloc((W * 3 + 1) * H);
  frames.forEach((f, i) => {
    const X = (i % cols) * fw, Y = Math.floor(i / cols) * fh;
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
      const v = f.data[Math.floor(y / scale) * f.w + Math.floor(x / scale)], o = (Y + y) * (W * 3 + 1) + 1 + (X + x) * 3;
      raw[o] = v & 255; raw[o + 1] = (v >> 8) & 255; raw[o + 2] = (v >> 16) & 255;
    }
  });
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 2;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw, { level: 3 })), chunk('IEND', Buffer.alloc(0))]));
}
