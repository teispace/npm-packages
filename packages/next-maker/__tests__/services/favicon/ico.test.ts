import { describe, expect, it } from 'vitest';
import { buildIco } from '../../../src/services/favicon/ico';

/** A frame where every pixel differs, with the left column transparent. */
const frame = (size: number) => ({
  size,
  pixels: Uint8Array.from({ length: size * size * 4 }, (_, i) => {
    const pixel = i >> 2;
    if (i % 4 === 3) return pixel % size === 0 ? 0 : 200;
    return (pixel * 3 + (i % 4) * 50) & 255;
  }),
});

describe('buildIco', () => {
  it('holds every frame, at the place its directory entry says', () => {
    // 33 needs a padded mask row; 256 is written as 0 in the directory.
    const frames = [16, 33, 256].map(frame);
    const ico = buildIco(frames);
    expect([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)]).toEqual([0, 1, 3]);

    let end = 6 + 3 * 16;
    frames.forEach(({ size, pixels }, i) => {
      const entry = 6 + i * 16;
      expect([ico[entry], ico[entry + 1]]).toEqual([size % 256, size % 256]);
      const start = ico.readUInt32LE(entry + 12);
      expect(start).toBe(end);
      end += ico.readUInt32LE(entry + 8);

      expect(ico.readInt32LE(start + 4)).toBe(size);
      expect(ico.readInt32LE(start + 8)).toBe(size * 2);
      const maskStride = Math.ceil(size / 32) * 4;
      let wrong = 0;
      for (let y = 0; y < size; y++) {
        const row = size - 1 - y;
        for (let x = 0; x < size; x++) {
          const at = start + 40 + (row * size + x) * 4;
          const [r, g, b, a] = pixels.subarray((y * size + x) * 4);
          if (ico[at] !== b || ico[at + 1] !== g || ico[at + 2] !== r || ico[at + 3] !== a) wrong++;
          const mask = ico[start + 40 + size * size * 4 + row * maskStride + (x >> 3)];
          if (((mask >> (7 - (x & 7))) & 1) !== (a === 0 ? 1 : 0)) wrong++;
        }
      }
      expect(wrong).toBe(0);
    });
    expect(ico.length).toBe(end);
  });
});
