/** One square image: RGBA bytes, row by row from the top. */
export interface IcoFrame {
  size: number;
  pixels: Uint8Array;
}

const DIRECTORY_ENTRY = 16;
const BITMAP_HEADER = 40;

/** A frame as the bitmap an ICO holds: BGRA from the bottom row up, then a 1-bit mask. */
const bitmap = ({ size, pixels }: IcoFrame): Buffer => {
  // Mask rows are padded to 32 bits.
  const maskStride = Math.ceil(size / 32) * 4;
  const maskStart = BITMAP_HEADER + size * size * 4;
  const out = Buffer.alloc(maskStart + maskStride * size);

  out.writeUInt32LE(BITMAP_HEADER, 0);
  out.writeInt32LE(size, 4);
  out.writeInt32LE(size * 2, 8); // the image and its mask, stacked
  out.writeUInt16LE(1, 12); // colour planes
  out.writeUInt16LE(32, 14); // bits per pixel

  for (let y = 0; y < size; y++) {
    const row = size - 1 - y;
    for (let x = 0; x < size; x++) {
      const from = (y * size + x) * 4;
      const to = BITMAP_HEADER + (row * size + x) * 4;
      out[to] = pixels[from + 2];
      out[to + 1] = pixels[from + 1];
      out[to + 2] = pixels[from];
      out[to + 3] = pixels[from + 3];
      if (pixels[from + 3] === 0) {
        out[maskStart + row * maskStride + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
  }
  return out;
};

/** A `.ico` file holding every frame, in the order given. */
export const buildIco = (frames: IcoFrame[]): Buffer => {
  const head = Buffer.alloc(6 + frames.length * DIRECTORY_ENTRY);
  head.writeUInt16LE(1, 2); // an icon, not a cursor
  head.writeUInt16LE(frames.length, 4);

  const images = frames.map(bitmap);
  let offset = head.length;
  frames.forEach(({ size }, i) => {
    const at = 6 + i * DIRECTORY_ENTRY;
    head[at] = head[at + 1] = size >= 256 ? 0 : size; // 0 stands for 256
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(images[i].length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += images[i].length;
  });
  return Buffer.concat([head, ...images]);
};
