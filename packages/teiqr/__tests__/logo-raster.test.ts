import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { encode } from '../src/core/encode.js';
import { embedImages } from '../src/export/image.js';
import { exportQr } from '../src/export/index.js';
import { decodePng, encodePng } from '../src/raster/png.js';
import { rasterize } from '../src/raster/scene-raster.js';
import { buildScene } from '../src/render/scene.js';
import { scan } from '../src/verify/api.js';

const matrix = encode('https://example.com', { ecc: 'H' });
const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');
const JPEG = `data:image/jpeg;base64,${base64(
  readFileSync(join(import.meta.dirname, 'fixtures/jpeg/qr-444.jpg')),
)}`;
const logo = (href: string) => ({
  logo: {
    href,
    sizeRatio: 0.2,
    padding: 0,
    shape: 'square' as const,
    excavate: true,
    background: null,
  },
});

/** A PNG data URI from a function giving each pixel's RGBA. */
const png = (size: number, at: (x: number, y: number) => number[]): string => {
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) pixels.set(at(x, y), (y * size + x) * 4);
  }
  return `data:image/png;base64,${base64(encodePng(pixels, size, size))}`;
};

const centre = (href: string, scale = 10): number[] => {
  const { pixels, width, height } = rasterize(matrix, logo(href), { scale, background: '#ffffff' });
  const at = ((height >> 1) * width + (width >> 1)) * 4;
  return [...pixels.subarray(at, at + 4)];
};

describe('a logo in raster output', () => {
  it('averages the pixels it shrinks instead of picking one', () => {
    const stripes = png(400, (x) => (x % 2 ? [255, 255, 255, 255] : [0, 0, 0, 255]));
    const [r, , , a] = centre(stripes, 4);
    expect(r).toBeGreaterThan(90);
    expect(r).toBeLessThan(165);
    expect(a).toBe(255);
  });

  it('does not let the colour of transparent pixels bleed in', () => {
    const stripes = png(400, (x) => (x % 2 ? [255, 0, 0, 255] : [0, 255, 0, 0]));
    const [r, g, b] = centre(stripes, 4);
    expect(r).toBe(255);
    // Red over white, so green and blue match; green ink would lift only green.
    expect(g).toBe(b);
  });

  it('keeps a flat colour exact at any size', () => {
    for (const size of [1, 3, 50, 333]) {
      expect(centre(png(size, () => [18, 52, 86, 255]))).toEqual([18, 52, 86, 255]);
    }
  });
});

describe('a JPEG logo', () => {
  it('is reported while no JPEG decoder is registered', async () => {
    vi.resetModules();
    const fresh = await import('../src/export/index.js');
    for (const format of ['png', 'pdf', 'eps'] as const) {
      expect(fresh.exportQr(matrix, logo(JPEG), format).omitted.join()).toMatch(/teiqr\/jpeg/);
    }
  });

  it('is drawn in PNG, PDF and EPS once there is one', async () => {
    await import('../src/jpeg.js');
    const fresh = await import('../src/export/index.js');
    for (const format of ['png', 'pdf', 'eps'] as const) {
      expect(fresh.exportQr(matrix, logo(JPEG), format).omitted).toEqual([]);
    }
    const image = decodePng(fresh.exportQr(matrix, logo(JPEG), 'png', { scale: 8 }).bytes);
    expect(scan({ data: image.pixels, width: image.width, height: image.height }).text).toBe(
      'https://example.com',
    );
  });
});

describe('a logo nothing can read', () => {
  it('is left out and named', () => {
    const svg = logo('data:image/svg+xml;base64,PHN2Zy8+');
    expect(rasterize(matrix, svg).omitted).toHaveLength(1);
    expect(exportQr(matrix, svg, 'pdf').omitted).toHaveLength(1);
    expect(embedImages(buildScene(matrix, svg)).size).toBe(0);
  });
});
