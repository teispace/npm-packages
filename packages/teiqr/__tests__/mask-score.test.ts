import { describe, expect, it } from 'vitest';
import { encode } from '../src/core/encode.js';
import { penaltyScore } from '../src/core/matrix.js';
import { planSegments } from '../src/core/segment.js';
import { sizeForVersion } from '../src/core/version.js';

/**
 * §7.8.3 one module at a time, written for reading rather than speed. The
 * encoder scores 32 modules at once, and this is what keeps it honest.
 */
const plainScore = (size: number, modules: Uint8Array): number => {
  let score = 0;
  const lines: number[][] = [];
  for (let i = 0; i < size; i++) {
    lines.push(Array.from({ length: size }, (_, j) => modules[i * size + j]));
    lines.push(Array.from({ length: size }, (_, j) => modules[j * size + i]));
  }

  for (const line of lines) {
    // Runs as [colour, length], with a quiet zone longer than any line around them.
    const runs: [number, number][] = [[0, size]];
    for (const module of line) {
      const last = runs[runs.length - 1];
      if (last[0] === module) last[1]++;
      else runs.push([module, 1]);
    }
    const last = runs[runs.length - 1];
    if (last[0] === 0) last[1] += size;
    else runs.push([0, size]);

    runs.forEach(([colour, length], i) => {
      const inQuiet = (i === 0 ? size : 0) + (i === runs.length - 1 ? size : 0);
      const inside = length - inQuiet;
      if (inside >= 5) score += 3 + (inside - 5);

      const n = length / 3;
      if (colour === 0 || !Number.isInteger(n) || i < 3 || i + 3 >= runs.length) return;
      const near = [i - 2, i - 1, i + 1, i + 2].every((k) => runs[k][1] === n);
      if (!near) return;
      const [before, after] = [runs[i - 3][1], runs[i + 3][1]];
      if (before >= 4 * n && after >= n) score += 40;
      if (after >= 4 * n && before >= n) score += 40;
    });
  }

  for (let y = 0; y + 1 < size; y++) {
    for (let x = 0; x + 1 < size; x++) {
      const at = y * size + x;
      const sum = modules[at] + modules[at + 1] + modules[at + size] + modules[at + size + 1];
      if (sum === 0 || sum === 4) score += 3;
    }
  }

  const dark = modules.reduce((a, b) => a + b, 0);
  const steps = Math.abs(dark / (size * size) - 0.5) * 20;
  return score + (Math.ceil(steps - 1e-9) - 1) * 10;
};

let seed = 1;
const random = (): number => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};

describe('penaltyScore', () => {
  it('matches a plain reading of the standard at every size', () => {
    for (let version = 1; version <= 40; version++) {
      const size = sizeForVersion(version);
      for (const [density, run] of [
        [0.5, 1],
        [0.7, 2],
        [0.3, 3],
        [0.95, 1],
      ]) {
        const modules = new Uint8Array(size * size);
        for (let i = 0, left = 0, colour = 0; i < modules.length; i++) {
          if (left-- <= 0) {
            colour = random() < density ? 1 : 0;
            left = run * (random() < 0.3 ? 3 : 1) - 1;
          }
          modules[i] = colour;
        }
        expect(penaltyScore({ size, modules })).toBe(plainScore(size, modules));
      }
    }
  });

  it('sees finder-like runs of every scale, across word boundaries and at both edges', () => {
    const size = 177;
    for (const unit of [1, 2, 3, 5, 9]) {
      for (let start = 0; start + 7 * unit <= size; start += start < 40 ? 1 : 13) {
        const modules = new Uint8Array(size * size);
        [1, 0, 1, 1, 1, 0, 1].forEach((colour, i) => {
          modules.fill(colour, 88 * size + start + i * unit, 88 * size + start + (i + 1) * unit);
        });
        expect(penaltyScore({ size, modules })).toBe(plainScore(size, modules));
      }
    }
  });
});

describe('choosing a mask', () => {
  it('takes the first of the lowest scores, at small and large sizes', () => {
    for (const version of [1, 2, 7, 14, 25, 40]) {
      for (const text of ['', 'A', '0'.repeat(20), `v${version}`]) {
        const options = { minVersion: version, boostEcc: false } as const;
        const scores = Array.from({ length: 8 }, (_, mask) => {
          const { size, modules } = encode(text, { ...options, mask });
          return plainScore(size, modules);
        });
        expect(encode(text, options).mask).toBe(scores.indexOf(Math.min(...scores)));
      }
    }
  });
});

describe('planning', () => {
  it('counts UTF-8 bytes as the encoder writes them, unpaired surrogates too', () => {
    const encoder = new TextEncoder();
    for (const text of ['a', 'é', '日', '😀', '\ud800', '\udc00x']) {
      const bytes = planSegments(text, 5).units.reduce((sum, unit) => sum + unit.byteLen, 0);
      expect(bytes).toBe(encoder.encode(text).length);
    }
  });
});
