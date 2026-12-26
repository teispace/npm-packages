/**
 * Rasterise a {@link Scene} to RGBA pixels, then to PNG.
 *
 * The scene is the same description SVG, PDF and EPS serialise from, so a PNG
 * produced here is geometrically identical to the SVG of the same symbol —
 * there is no second code path to drift.
 */

import type { QrMatrix } from '../core/types.js';
import { buildScene, type Scene, type SceneItem } from '../render/scene.js';
import { roundedRect } from '../render/shapes.js';
import type { Fill, QrStyle } from '../render/types.js';
import { decodeImageUri, UNREADABLE_LOGO } from './image-source.js';
import { encodePng, type PngOptions } from './png.js';
import { makePaint, parsePathData, Raster, type Transform } from './rasterize.js';

export interface RasterOptions {
  /**
   * Device pixels per module. Overrides the style's `moduleSize`. A printed
   * code wants roughly 10-20; a favicon-sized one, 2-4.
   */
  scale?: number;
  /** Exact output width in pixels. Takes precedence over `scale`. */
  width?: number;
  /**
   * Colour composited underneath the whole image, for formats without alpha.
   * `null` (the default) keeps transparency.
   */
  background?: string | null;
}

export interface RasterResult {
  readonly pixels: Uint8Array;
  readonly width: number;
  readonly height: number;
  /**
   * Scene features this rasteriser could not draw. Empty for every symbol that
   * does not use a frame label or a non-PNG logo — see the notes on each below.
   */
  readonly omitted: readonly string[];
}

/** Bounding box of path data, used to place gradients the way SVG does. */
const pathBounds = (d: string, t: Transform): { x: number; y: number; w: number; h: number } => {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const sub of parsePathData(d)) {
    const visit = (px: number, py: number): void => {
      const x = px * t.scale + t.offsetX;
      const y = py * t.scale + t.offsetY;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    };
    visit(sub.start.x, sub.start.y);
    for (const seg of sub.segments) {
      if (seg.kind === 'cubic') {
        // Control points bound the curve, which is enough for gradient placement.
        visit(seg.x1, seg.y1);
        visit(seg.x2, seg.y2);
      }
      visit(seg.x, seg.y);
    }
  }

  if (!Number.isFinite(minX)) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
};

/**
 * Draw an image scaled into a device-space box.
 *
 * Each device pixel takes the average of the image pixels it covers. A logo is
 * usually far larger than the space it gets, and picking one pixel out of many
 * leaves its edges jagged. Enlarged, a pixel covers one source pixel at most.
 */
const drawImage = (
  target: Raster,
  image: { pixels: Uint8Array; width: number; height: number },
  x: number,
  y: number,
  w: number,
  h: number,
): void => {
  // `preserveAspectRatio="xMidYMid meet"`, matching the SVG renderer.
  const ratio = Math.min(w / image.width, h / image.height);
  const drawW = image.width * ratio;
  const drawH = image.height * ratio;
  const originX = x + (w - drawW) / 2;
  const originY = y + (h - drawH) / 2;

  const x0 = Math.max(0, Math.floor(originX));
  const y0 = Math.max(0, Math.floor(originY));
  const x1 = Math.min(target.width, Math.ceil(originX + drawW));
  const y1 = Math.min(target.height, Math.ceil(originY + drawH));

  /** Image pixels under device pixel `at`, half-open, and always at least one. */
  const covered = (at: number, origin: number, drawn: number, size: number): [number, number] => {
    const from = ((at - origin) / drawn) * size;
    const to = ((at + 1 - origin) / drawn) * size;
    const centre = Math.floor((from + to) / 2);
    const start = Math.max(0, Math.min(centre, Math.round(from)));
    return [start, Math.min(size, Math.max(centre + 1, Math.round(to)))];
  };
  const columns: [number, number][] = [];
  for (let px = x0; px < x1; px++) columns.push(covered(px, originX, drawW, image.width));

  for (let py = y0; py < y1; py++) {
    const [top, bottom] = covered(py, originY, drawH, image.height);
    for (let px = x0; px < x1; px++) {
      const [left, right] = columns[px - x0];
      // An edge pixel mostly outside the image covers none of it.
      const count = (right - left) * (bottom - top);
      if (right <= left || bottom <= top) continue;

      // Weighted by alpha, so a transparent pixel's colour does not bleed in.
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = top; sy < bottom; sy++) {
        for (let si = (sy * image.width + left) * 4, n = right - left; n > 0; n--, si += 4) {
          const weight = image.pixels[si + 3];
          r += image.pixels[si] * weight;
          g += image.pixels[si + 1] * weight;
          b += image.pixels[si + 2] * weight;
          a += weight;
        }
      }
      if (a === 0) continue;

      const di = (py * target.width + px) * 4;
      const alpha = a / (count * 255);
      const under = (target.pixels[di + 3] / 255) * (1 - alpha);
      const outA = alpha + under;
      target.pixels[di] = Math.round(((r / a) * alpha + target.pixels[di] * under) / outA);
      target.pixels[di + 1] = Math.round(((g / a) * alpha + target.pixels[di + 1] * under) / outA);
      target.pixels[di + 2] = Math.round(((b / a) * alpha + target.pixels[di + 2] * under) / outA);
      target.pixels[di + 3] = Math.round(outA * 255);
    }
  }
};

/** Rasterise a built scene to RGBA pixels. */
export const rasterizeScene = (scene: Scene, options: RasterOptions = {}): RasterResult => {
  const scale =
    options.width !== undefined
      ? options.width / scene.width
      : (options.scale ?? scene.style.moduleSize);
  const width = Math.max(1, Math.round(scene.width * scale));
  const height = Math.max(1, Math.round(scene.height * scale));

  const target = new Raster(width, height);
  const omitted: string[] = [];

  if (options.background) {
    const paint = makePaint({ kind: 'solid', color: options.background } as Fill, {
      x: 0,
      y: 0,
      w: width,
      h: height,
    });
    const [r, g, b, a] = paint(0, 0);
    target.clear(r, g, b, a);
  }

  const outer: Transform = { scale, offsetX: 0, offsetY: 0 };
  const inCode: Transform = {
    scale,
    offsetX: scene.codeOffset.x * scale,
    offsetY: scene.codeOffset.y * scale,
  };

  const draw = (item: SceneItem): void => {
    switch (item.kind) {
      case 'rect': {
        const d = roundedRect(item.x, item.y, item.w, item.h, 0, 0, 0, 0);
        const box = pathBounds(d, outer);
        target.fill(parsePathData(d), false, makePaint(item.fill, box), outer);
        break;
      }
      case 'path': {
        const t = item.inCode ? inCode : outer;
        const box = pathBounds(item.d, t);
        target.fill(parsePathData(item.d), item.evenOdd, makePaint(item.fill, box), t);
        break;
      }
      case 'image': {
        const image = decodeImageUri(item.href);
        if (!image) {
          omitted.push(UNREADABLE_LOGO);
          break;
        }
        drawImage(target, image, item.x * scale, item.y * scale, item.w * scale, item.h * scale);
        break;
      }
      case 'text':
        // Drawing text needs a font engine and font data, which would dwarf
        // the rest of this package. SVG, PDF and EPS all render frame labels
        // correctly; raster output reports the omission rather than silently
        // dropping it.
        omitted.push('frame label text (use SVG or PDF for labelled codes)');
        break;
      default:
        break;
    }
  };

  for (const item of scene.items) draw(item);

  return { pixels: target.pixels, width, height, omitted };
};

/** Rasterise a symbol straight to RGBA pixels. */
export const rasterize = (
  matrix: QrMatrix,
  style: Partial<QrStyle> = {},
  options: RasterOptions = {},
): RasterResult => rasterizeScene(buildScene(matrix, style), options);

/**
 * Render a symbol as PNG bytes.
 *
 * Synchronous, dependency-free, and identical in Node, browsers, Cloudflare
 * Workers, Deno and Bun — no canvas, no native module, no build step.
 *
 * @example
 * const png = toPng(encode('https://example.com'), { moduleShape: 'rounded' }, { scale: 12 });
 * await writeFile('qr.png', png);
 */
export const toPng = (
  matrix: QrMatrix,
  style: Partial<QrStyle> = {},
  options: RasterOptions & PngOptions = {},
): Uint8Array => {
  const { pixels, width, height } = rasterize(matrix, style, options);
  return encodePng(pixels, width, height, options);
};
