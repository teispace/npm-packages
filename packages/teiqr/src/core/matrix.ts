/**
 * Module placement, masking and mask selection.
 *
 * Everything here follows ISO/IEC 18004 §7.7-7.9. The one part worth reading
 * closely is {@link penaltyScore}: it is where several widely-used encoders
 * quietly diverge from the standard and pick a non-conformant mask.
 */

import { type EccLevel, MODULE, type QrMatrix } from './types.js';
import { alignmentPatternPositions, ECC_FORMAT_BITS, sizeForVersion } from './version.js';

/** §7.8.3 Table 11 penalty weights. */
const PENALTY_N1 = 3;
const PENALTY_N2 = 3;
const PENALTY_N3 = 40;
const PENALTY_N4 = 10;

/**
 * §7.8.2 Table 10. Index is the mask reference, 0-7.
 *
 * Exported because the decoder must undo exactly the mask the encoder applied.
 * Two copies of this table is a classic source of encoder/decoder drift.
 */
export const MASK_FUNCTIONS: ReadonlyArray<(x: number, y: number) => boolean> = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

const getBit = (value: number, index: number): boolean => ((value >>> index) & 1) !== 0;

interface Grid {
  size: number;
  modules: Uint8Array;
  kinds: Uint8Array;
}

const setFn = (g: Grid, x: number, y: number, dark: boolean, kind: number): void => {
  if (x < 0 || y < 0 || x >= g.size || y >= g.size) return;
  g.modules[y * g.size + x] = dark ? 1 : 0;
  g.kinds[y * g.size + x] = kind;
};

const drawFinder = (g: Grid, ox: number, oy: number): void => {
  // The separator is the light ring one module outside the 7x7, so sweep -1..7.
  for (let dy = -1; dy <= 7; dy++) {
    for (let dx = -1; dx <= 7; dx++) {
      const x = ox + dx;
      const y = oy + dy;
      if (x < 0 || y < 0 || x >= g.size || y >= g.size) continue;

      const inside = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6;
      if (!inside) {
        setFn(g, x, y, false, MODULE.SEPARATOR);
        continue;
      }
      // Chebyshev distance from the centre: 0-1 is the dark core, 2 the light
      // ring, 3 the dark border.
      const dist = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
      setFn(g, x, y, dist !== 2, MODULE.FINDER);
    }
  }
};

const drawAlignment = (g: Grid, cx: number, cy: number): void => {
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const dist = Math.max(Math.abs(dx), Math.abs(dy));
      setFn(g, cx + dx, cy + dy, dist !== 1, MODULE.ALIGNMENT);
    }
  }
};

/** 15-bit format information: 5 data bits, BCH(15,5) parity, XOR mask 0x5412. */
export const formatBits = (ecc: EccLevel, mask: number): number => {
  const data = (ECC_FORMAT_BITS[ecc] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return (((data << 10) | rem) ^ 0x5412) >>> 0;
};

/** 18-bit version information: 6 data bits plus BCH(18,6) parity. */
export const versionBits = (version: number): number => {
  let rem = version;
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  return ((version << 12) | rem) >>> 0;
};

type Put = (x: number, y: number, dark: boolean) => void;

const eachFormatModule = (size: number, bits: number, put: Put): void => {
  // First copy, wrapped around the top-left finder.
  for (let i = 0; i <= 5; i++) put(8, i, getBit(bits, i));
  put(8, 7, getBit(bits, 6));
  put(8, 8, getBit(bits, 7));
  put(7, 8, getBit(bits, 8));
  for (let i = 9; i < 15; i++) put(14 - i, 8, getBit(bits, i));

  // Second copy, split between the other two finders.
  for (let i = 0; i < 8; i++) put(size - 1 - i, 8, getBit(bits, i));
  for (let i = 8; i < 15; i++) put(8, size - 15 + i, getBit(bits, i));
};

const drawFormatBits = (g: Grid, ecc: EccLevel, mask: number): void => {
  eachFormatModule(g.size, formatBits(ecc, mask), (x, y, dark) =>
    setFn(g, x, y, dark, MODULE.FORMAT),
  );

  // The one permanently dark module, §7.9.1.
  setFn(g, 8, g.size - 8, true, MODULE.DARK);
};

const drawVersionBits = (g: Grid, version: number): void => {
  if (version < 7) return;
  const bits = versionBits(version);

  for (let i = 0; i < 18; i++) {
    const bit = getBit(bits, i);
    const a = g.size - 11 + (i % 3);
    const b = Math.floor(i / 3);
    setFn(g, a, b, bit, MODULE.VERSION);
    setFn(g, b, a, bit, MODULE.VERSION);
  }
};

const drawFunctionPatterns = (g: Grid, version: number, ecc: EccLevel): void => {
  const { size } = g;

  // Timing runs only between the separators; the corners belong to the finders.
  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    setFn(g, 6, i, dark, MODULE.TIMING);
    setFn(g, i, 6, dark, MODULE.TIMING);
  }

  drawFinder(g, 0, 0);
  drawFinder(g, size - 7, 0);
  drawFinder(g, 0, size - 7);

  const positions = alignmentPatternPositions(version);
  const n = positions.length;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      // The three finder corners already own these cells.
      const isCorner = (i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0);
      if (!isCorner) drawAlignment(g, positions[i], positions[j]);
    }
  }

  // Reserve the format and version areas. Real format values are written per mask.
  drawFormatBits(g, ecc, 0);
  drawVersionBits(g, version);
};

/**
 * The order data bits are written into the grid: two-module-wide columns
 * walked right to left, alternating upward and downward, skipping function
 * patterns.
 *
 * Exported because two other subsystems need the same walk. The validator runs
 * it to work out which codewords a logo actually damages, and the verifier
 * runs it in reverse to read a symbol back. Deriving all three from one
 * function is what keeps them from drifting apart.
 */
export const dataModuleSequence = (size: number, kinds: Uint8Array): Int32Array => {
  const order = new Int32Array(size * size);
  let count = 0;

  for (let right = size - 1; right >= 1; right -= 2) {
    // Column 6 is the vertical timing pattern; the pairing shifts left past it.
    if (right === 6) right = 5;

    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        const idx = y * size + x;
        if (kinds[idx] === MODULE.DATA) order[count++] = idx;
      }
    }
  }

  return order.subarray(0, count);
};

const placeCodewords = (g: Grid, data: Uint8Array, order: Int32Array): void => {
  const bits = data.length * 8;
  for (let i = 0; i < order.length && i < bits; i++) {
    g.modules[order[i]] = (data[i >>> 3] >>> (7 - (i & 7))) & 1;
  }
};

/**
 * A grid as bits, 32 modules to a word, once by rows and once by columns.
 *
 * Choosing a mask means scoring the whole symbol eight times, and that used to
 * be nearly all the time an encode took. Every feature the standard scores is a
 * pattern along a line, so on packed lines it can be tested for 32 modules at
 * once. Line `i` is the `WORDS` words from `i * WORDS`; module 0 is bit 0.
 */
interface Lines {
  rows: Int32Array;
  cols: Int32Array;
}

/** 177 modules need six words. The seventh stays 0, so shifts can read past the end. */
const WORDS = 7;

const packLines = (size: number, isSet: (index: number) => boolean): Lines => {
  const rows = new Int32Array(size * WORDS);
  const cols = new Int32Array(size * WORDS);
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i++) {
      if (!isSet(i)) continue;
      rows[y * WORDS + (x >>> 5)] |= 1 << (x & 31);
      cols[x * WORDS + (y >>> 5)] |= 1 << (y & 31);
    }
  }
  return { rows, cols };
};

/** Every mask function repeats after 12 modules in both directions. */
const MASK_PERIOD = 12;
const MASK_LINES: Lines[] = [];

/** Rows and columns 0-11 of a mask, each as long as the largest symbol. */
const maskLines = (mask: number): Lines => {
  let lines = MASK_LINES[mask];
  if (!lines) {
    lines = {
      rows: new Int32Array(MASK_PERIOD * WORDS),
      cols: new Int32Array(MASK_PERIOD * WORDS),
    };
    const fn = MASK_FUNCTIONS[mask];
    for (let line = 0; line < MASK_PERIOD; line++) {
      for (let i = 0; i < (WORDS - 1) * 32; i++) {
        const word = line * WORDS + (i >>> 5);
        if (fn(i, line)) lines.rows[word] |= 1 << (i & 31);
        if (fn(line, i)) lines.cols[word] |= 1 << (i & 31);
      }
    }
    MASK_LINES[mask] = lines;
  }
  return lines;
};

/** `out = base`, with the modules in `data` flipped where the mask says so. */
const maskInto = (
  out: Int32Array,
  base: Int32Array,
  data: Int32Array,
  pattern: Int32Array,
): void => {
  for (let i = 0, p = 0; i < out.length; i++) {
    out[i] = base[i] ^ (data[i] & pattern[p]);
    if (++p === pattern.length) p = 0;
  }
};

const popcount = (value: number): number => {
  let v = value - ((value >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
};

/**
 * Feature 3 for one line: finder-like 1:1:3:1:1 runs of any scale, with light
 * modules four units wide on one side and one unit on the other. Outside the
 * symbol is quiet zone, which counts as light.
 *
 * `start` is where the middle, three units wide, begins.
 */
const finderPenaltyAt = (
  lines: Int32Array,
  offset: number,
  size: number,
  start: number,
): number => {
  const dark = (i: number): boolean =>
    i >= 0 && i < size && ((lines[offset + (i >>> 5)] >>> (i & 31)) & 1) !== 0;
  /** Whether `count` modules from `from` are all of one colour. */
  const all = (from: number, count: number, colour: boolean): boolean => {
    for (let i = 0; i < count; i++) if (dark(from + i) !== colour) return false;
    return true;
  };

  let end = start;
  while (dark(end)) end++;
  const unit = (end - start) / 3;
  if (!Number.isInteger(unit)) return 0;

  const left = start - 2 * unit;
  const right = end + 2 * unit;
  if (
    !all(start - unit, unit, false) ||
    !all(end, unit, false) ||
    !all(left, unit, true) ||
    !all(end + unit, unit, true) ||
    !all(left - unit, unit, false) ||
    !all(right, unit, false)
  ) {
    return 0;
  }
  return (all(left - 4 * unit, 4 * unit, false) ? 1 : 0) + (all(right, 4 * unit, false) ? 1 : 0);
};

/** Features 1 and 3 for every line in one direction. */
const linePenalty = (lines: Int32Array, size: number): number => {
  let result = 0;
  const words = ((size + 31) >>> 5) | 0;

  for (let line = 0, at = 0; line < size; line++, at += WORDS) {
    let previousRuns = 0;
    let previous = 0;

    for (let w = 0; w < words; w++) {
      const cur = lines[at + w];
      const next = lines[at + w + 1];
      const s1 = (cur >>> 1) | (next << 31);
      const s2 = (cur >>> 2) | (next << 30);
      const s3 = (cur >>> 3) | (next << 29);
      const s4 = (cur >>> 4) | (next << 28);

      // Feature 1. A run of n >= 5 scores n - 2. It holds n - 4 places where
      // five equal modules start, so that is one per place and two per run.
      let runs = (cur & s1 & s2 & s3 & s4) | ~(cur | s1 | s2 | s3 | s4);
      const left = size - 4 - (w << 5);
      if (left < 32) runs &= left > 0 ? (1 << left) - 1 : 0;
      if (runs !== 0) {
        const starts = runs & ~((runs << 1) | (previousRuns >>> 31));
        result += popcount(runs) + (PENALTY_N1 - 1) * popcount(starts);
      }
      previousRuns = runs;

      // Feature 3. A candidate is three dark modules with a light one before
      // them, and then either a light one (a middle of exactly three, which
      // also needs a dark one two before it) or three more dark ones.
      const p1 = (cur << 1) | (previous >>> 31);
      const p2 = (cur << 2) | (previous >>> 30);
      const s5 = (cur >>> 5) | (next << 27);
      let middles = cur & s1 & s2 & ~p1 & ((~s3 & p2 & s4) | (s3 & s4 & s5 & ~p2));
      while (middles !== 0) {
        const bit = 31 - Math.clz32(middles);
        result += PENALTY_N3 * finderPenaltyAt(lines, at, size, (w << 5) + bit);
        middles ^= 1 << bit;
      }
      previous = cur;
    }
  }
  return result;
};

/** Features 2 and 4, which need only one direction. */
const areaPenalty = (rows: Int32Array, size: number): number => {
  let result = 0;
  let dark = 0;
  const words = ((size + 31) >>> 5) | 0;

  for (let at = 0; at < size * WORDS; at += WORDS) {
    const last = at === (size - 1) * WORDS;
    for (let w = 0; w < words; w++) {
      const a = rows[at + w];
      dark += popcount(a);
      if (last) continue;

      // Feature 2: a module equal to the ones right, below and diagonally.
      const b = rows[at + WORDS + w];
      const a1 = (a >>> 1) | (rows[at + w + 1] << 31);
      const b1 = (b >>> 1) | (rows[at + WORDS + w + 1] << 31);
      let blocks = (a & b & a1 & b1) | ~(a | b | a1 | b1);
      const left = size - 1 - (w << 5);
      if (left < 32) blocks &= left > 0 ? (1 << left) - 1 : 0;
      result += PENALTY_N2 * popcount(blocks);
    }
  }

  // Feature 4: deviation from an even dark/light split, in complete 5% steps.
  // `dark * 20 - total * 10` is `total * (20p - 10)`, so dividing by total
  // gives 20|p - 0.5| — the deviation measured in 5% steps — without ever
  // leaving integer arithmetic. Module counts are always odd squared, so the
  // deviation is never exactly zero and `ceil(d) - 1` cannot go negative.
  const total = size * size;
  const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
  return result + k * PENALTY_N4;
};

/**
 * ISO/IEC 18004 §7.8.3 penalty score. Lower is better.
 *
 * Feature 4 is the subtle one. Table 11 defines it as `N4 * k` where k "rates
 * the deviation of the proportion of dark modules from 50% in steps of 5%",
 * with the note that the score is 0 between 45% and 55% and 10 between 40%
 * and 60%. That makes k the number of *complete* 5% steps, counted
 * symmetrically, which is what the expression below computes.
 *
 * Getting this wrong is easy and consequential: the most-downloaded QR
 * encoder on npm rounds one side of 50% and truncates the other, so it selects
 * a different mask than the standard requires on half of all symbols. The
 * result still scans, but it is not conformant. A regression test pins this
 * against a brute-force check of the spec text across every version.
 */
export const penaltyScore = (g: Pick<Grid, 'size' | 'modules'>): number => {
  const { rows, cols } = packLines(g.size, (i) => g.modules[i] !== 0);
  return areaPenalty(rows, g.size) + linePenalty(rows, g.size) + linePenalty(cols, g.size);
};

/**
 * Trial all eight masks and return the one with the lowest penalty, as the
 * standard requires. The lowest number wins a tie.
 */
const chooseMask = (g: Grid, ecc: EccLevel, data: Lines): number => {
  const { size } = g;
  const base = packLines(size, (i) => g.modules[i] !== 0);
  const rows = new Int32Array(base.rows.length);
  const cols = new Int32Array(base.cols.length);

  const put: Put = (x, y, dark) => {
    const row = y * WORDS + (x >>> 5);
    const col = x * WORDS + (y >>> 5);
    const xBit = 1 << (x & 31);
    const yBit = 1 << (y & 31);
    base.rows[row] = dark ? base.rows[row] | xBit : base.rows[row] & ~xBit;
    base.cols[col] = dark ? base.cols[col] | yBit : base.cols[col] & ~yBit;
  };

  let best = Number.POSITIVE_INFINITY;
  let chosen = 0;
  for (let mask = 0; mask < 8; mask++) {
    // Format information is part of what is scored, and it names the mask.
    eachFormatModule(size, formatBits(ecc, mask), put);
    const pattern = maskLines(mask);
    maskInto(rows, base.rows, data.rows, pattern.rows);

    // A score only grows, so a mask that is already no better can stop here.
    let score = areaPenalty(rows, size) + linePenalty(rows, size);
    if (score >= best) continue;
    maskInto(cols, base.cols, data.cols, pattern.cols);
    score += linePenalty(cols, size);
    if (score < best) {
      best = score;
      chosen = mask;
    }
  }
  return chosen;
};

const applyMask = (g: Grid, mask: number, data: Lines): void => {
  const { size, modules } = g;
  const pattern = maskLines(mask).rows;
  for (let y = 0, i = 0; y < size; y++) {
    const from = y * WORDS;
    const line = (y % MASK_PERIOD) * WORDS;
    for (let x = 0; x < size; x++, i++) {
      const w = x >>> 5;
      modules[i] ^= ((data.rows[from + w] & pattern[line + w]) >>> (x & 31)) & 1;
    }
  }
};

/**
 * The module-role map for a version, with no data placed.
 *
 * The verifier needs this: after reading a grid of light and dark modules out
 * of an image it knows nothing about which cells are function patterns, and
 * {@link dataModuleSequence} cannot run without that. Regenerating the roles
 * from the version alone is exact, because function patterns depend on nothing
 * but the version.
 */
export const functionPatternKinds = (version: number, ecc: EccLevel = 'M'): Uint8Array => {
  const size = sizeForVersion(version);
  const g: Grid = {
    size,
    modules: new Uint8Array(size * size),
    kinds: new Uint8Array(size * size),
  };
  drawFunctionPatterns(g, version, ecc);
  return g.kinds;
};

/** Place codewords, choose a mask unless one is given, and return the finished symbol. */
export const buildMatrix = (
  version: number,
  ecc: EccLevel,
  codewords: Uint8Array,
  maskOverride?: number,
): QrMatrix => {
  const size = sizeForVersion(version);
  const g: Grid = {
    size,
    modules: new Uint8Array(size * size),
    kinds: new Uint8Array(size * size),
  };

  drawFunctionPatterns(g, version, ecc);
  const order = dataModuleSequence(size, g.kinds);
  placeCodewords(g, codewords, order);

  const data = packLines(size, (i) => g.kinds[i] === MODULE.DATA);
  const chosen = maskOverride ?? chooseMask(g, ecc, data);
  applyMask(g, chosen, data);
  drawFormatBits(g, ecc, chosen);

  return { size, version, ecc, mask: chosen, modules: g.modules, kinds: g.kinds };
};

export type { Grid };
