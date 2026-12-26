import type { DocxImage } from './write.js';

const u16 = (d: Uint8Array, at: number) => ((d[at] ?? 0) << 8) | (d[at + 1] ?? 0);
const le16 = (d: Uint8Array, at: number) => (d[at] ?? 0) | ((d[at + 1] ?? 0) << 8);

/** An image Word can show, with its size read from its header; `null` for any other. */
export function readImage(data: Uint8Array<ArrayBuffer>): DocxImage | null {
  const starts = (...bytes: number[]) => bytes.every((byte, i) => data[i] === byte);
  if (starts(0x89, 0x50, 0x4e, 0x47))
    return { data, type: 'png', width: u16(data, 18), height: u16(data, 22) };
  if (starts(0x47, 0x49, 0x46))
    return { data, type: 'gif', width: le16(data, 6), height: le16(data, 8) };
  if (starts(0x42, 0x4d))
    return { data, type: 'bmp', width: le16(data, 18), height: Math.abs(le16(data, 22)) };
  if (!starts(0xff, 0xd8)) return null;
  // JPEG: the size is in the frame header, past the segments before it.
  for (let at = 2; at + 9 < data.length; ) {
    if (data[at] !== 0xff) break;
    const marker = data[at + 1] as number;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
      return { data, type: 'jpeg', width: u16(data, at + 7), height: u16(data, at + 5) };
    at += 2 + u16(data, at + 2);
  }
  return { data, type: 'jpeg', width: 0, height: 0 };
}

/** Draw an image the browser can show and Word cannot (WebP, AVIF, SVG) as PNG. */
async function toPng(blob: Blob): Promise<DocxImage | null> {
  const url = URL.createObjectURL(blob);
  try {
    const img = document.createElement('img');
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 300;
    canvas.height = img.naturalHeight || 150;
    canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
    const png = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
    return png && readImage(new Uint8Array(await png.arrayBuffer()));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The images HTML refers to. One that cannot be had is left out, never an error. */
export async function loadImages(
  sources: readonly string[],
  load: (src: string) => Promise<Blob | null>,
): Promise<Map<string, DocxImage>> {
  const images = new Map<string, DocxImage>();
  await Promise.all(
    sources.map(async (src) => {
      try {
        const blob = await load(src);
        if (!blob) return;
        const image = readImage(new Uint8Array(await blob.arrayBuffer())) ?? (await toPng(blob));
        if (image) images.set(src, image);
      } catch {
        // Its description goes in its place.
      }
    }),
  );
  return images;
}

/** An image's file: `data:` read in place (a CSP may refuse to fetch it), the rest fetched. */
export async function fetchImage(src: string): Promise<Blob | null> {
  const inline = /^data:([^;,]+)((?:;[^;,]+)*?)(;base64)?,/i.exec(src);
  if (inline) {
    const body = src.slice(inline[0].length);
    if (!inline[3]) return new Blob([decodeURIComponent(body)], { type: inline[1] });
    const text = atob(body);
    return new Blob([Uint8Array.from(text, (c) => c.charCodeAt(0))], { type: inline[1] });
  }
  const response = await fetch(src);
  return response.ok ? response.blob() : null;
}
