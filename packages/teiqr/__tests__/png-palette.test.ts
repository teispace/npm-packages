import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { encode } from '../src/core/encode.js';
import { decodePng, encodePng } from '../src/raster/png.js';
import { toPng } from '../src/raster/scene-raster.js';

/** An image of `count` different colours, the last ones not opaque if asked. */
const image = (count: number, width: number, height: number, translucent = false): Uint8Array => {
  const pixels = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const c = (i * 7) % count;
    pixels.set([c & 255, c >> 8, 255 - (c & 255), translucent ? 255 - (c % 200) : 255], i * 4);
  }
  return pixels;
};

/** Chunk names and data. */
const chunks = (png: Uint8Array): Map<string, Uint8Array> => {
  const view = new DataView(png.buffer, png.byteOffset);
  const found = new Map<string, Uint8Array>();
  for (let at = 8; at < png.length; ) {
    const length = view.getUint32(at);
    const name = String.fromCharCode(...png.subarray(at + 4, at + 8));
    found.set(name, png.subarray(at + 8, at + 8 + length));
    at += length + 12;
  }
  return found;
};

describe('PNG palettes', () => {
  it('keeps every pixel, at each depth and at widths that end inside a byte', () => {
    for (const [count, depth, type] of [
      [1, 1, 3],
      [2, 1, 3],
      [3, 2, 3],
      [4, 2, 3],
      [5, 4, 3],
      [16, 4, 3],
      [17, 8, 3],
      [256, 8, 3],
      [257, 8, 6],
    ]) {
      for (const width of [1, 7, 8, 33]) {
        for (const translucent of [false, true]) {
          const pixels = image(count, width, 67, translucent);
          const png = encodePng(pixels, width, 67);
          const distinct = new Set(
            Array.from({ length: width * 67 }, (_, i) => pixels.subarray(i * 4, i * 4 + 4).join()),
          ).size;
          const header = chunks(png).get('IHDR') as Uint8Array;
          if (distinct === count) expect([header[8], header[9]]).toEqual([depth, type]);
          expect(decodePng(png).pixels).toEqual(pixels);
        }
      }
    }
  });

  it('writes a plain code at one bit a pixel, in a stream zlib reads', () => {
    const png = toPng(encode('https://example.com'), {}, { scale: 8, background: '#ffffff' });
    const parts = chunks(png);
    expect([...parts.keys()]).toEqual(['IHDR', 'PLTE', 'IDAT', 'IEND']);
    const { width, height } = decodePng(png);
    expect(inflateSync(parts.get('IDAT') as Uint8Array).length).toBe(
      (Math.ceil(width / 8) + 1) * height,
    );
    expect(png.length).toBeLessThan(1500);
  });

  it('keeps transparency', () => {
    const png = toPng(encode('x'), { background: null }, { scale: 4 });
    expect(chunks(png).has('tRNS')).toBe(true);
    expect(decodePng(png).pixels[3]).toBe(0);
  });
});
