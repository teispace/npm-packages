/**
 * The little of ZIP a .docx needs, over the platform's own deflate: no
 * library to ship. Reading takes stored and deflated entries, and stops at
 * a size limit whatever the archive claims about itself.
 */

const TABLE = /* @__PURE__ */ (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++)
    c = (TABLE[(c ^ (data[i] as number)) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

type Bytes = Uint8Array<ArrayBuffer>;

/** Run bytes through a transform, failing once more than `max` come out. */
async function pump(
  data: Bytes,
  transform: ReadableWritablePair<Uint8Array, BufferSource>,
  max: number,
): Promise<Bytes> {
  const writer = transform.writable.getWriter();
  // A bad stream rejects both ends; the reader's error is the one reported.
  void writer.write(data).catch(() => {});
  void writer.close().catch(() => {});
  const reader = transform.readable.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      void reader.cancel().catch(() => {});
      throw new RangeError('teieditor: the file unpacks to more than is allowed');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

/** Deflated, or `null` where the platform cannot (the entry is stored then). */
async function deflate(data: Bytes): Promise<Bytes | null> {
  try {
    return await pump(data, new CompressionStream('deflate-raw'), Number.POSITIVE_INFINITY);
  } catch {
    return null;
  }
}

/** An archive of `files`, in order. The same files always give the same bytes. */
export async function zip(files: ReadonlyMap<string, string | Bytes>): Promise<Bytes> {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  for (const [path, content] of files) {
    const name = encoder.encode(path);
    const data = typeof content === 'string' ? encoder.encode(content) : content;
    const packed = await deflate(data);
    const small = packed && packed.length < data.length ? packed : null;
    const body = small ?? data;
    // The fields both headers share: version, flags (UTF-8), method, time,
    // date (1 January 1980), CRC, sizes, name length, extra length.
    const shared = new DataView(new ArrayBuffer(26));
    shared.setUint16(0, 20, true);
    shared.setUint16(2, 0x0800, true);
    shared.setUint16(4, small ? 8 : 0, true);
    shared.setUint16(8, 0x21, true);
    shared.setUint32(10, crc32(data), true);
    shared.setUint32(14, body.length, true);
    shared.setUint32(18, data.length, true);
    shared.setUint16(22, name.length, true);
    const fields = new Uint8Array(shared.buffer);
    const local = new Uint8Array(30 + name.length);
    local.set([0x50, 0x4b, 3, 4]);
    local.set(fields, 4);
    local.set(name, 30);
    const central = new Uint8Array(46 + name.length);
    central.set([0x50, 0x4b, 1, 2, 20, 0]);
    central.set(fields, 6);
    new DataView(central.buffer).setUint32(42, offset, true);
    central.set(name, 46);
    parts.push(local, body);
    directory.push(central);
    offset += local.length + body.length;
  }
  const size = directory.reduce((sum, entry) => sum + entry.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, directory.length, true);
  end.setUint16(10, directory.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  const out = new Uint8Array(offset + size + 22);
  let at = 0;
  for (const part of [...parts, ...directory, new Uint8Array(end.buffer)]) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export interface Archive {
  has(path: string): boolean;
  /** An entry's bytes; `null` when there is none by that name. */
  read(path: string): Promise<Bytes | null>;
}

/** Open an archive. `maxSize` bounds what all reads together may unpack. */
export function unzip(data: Bytes, maxSize: number): Archive {
  const bad = () => new TypeError('teieditor: not a readable .docx file');
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  // The directory's end record: last in the file, before a comment of up to 64 KB.
  let end = data.length - 22;
  const stop = Math.max(0, end - 0xffff);
  while (end >= stop && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < stop || end < 0) throw bad();
  const decoder = new TextDecoder();
  const entries = new Map<string, { method: number; size: number; offset: number }>();
  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left--) {
    if (at + 46 > data.length || view.getUint32(at, true) !== 0x02014b50) throw bad();
    const name = view.getUint16(at + 28, true);
    entries.set(decoder.decode(data.subarray(at + 46, at + 46 + name)).toLowerCase(), {
      method: view.getUint16(at + 10, true),
      size: view.getUint32(at + 20, true),
      offset: view.getUint32(at + 42, true),
    });
    at += 46 + name + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  let budget = maxSize;
  return {
    has: (path) => entries.has(path.toLowerCase()),
    async read(path) {
      const entry = entries.get(path.toLowerCase());
      if (!entry) return null;
      if (entry.offset + 30 > data.length || view.getUint32(entry.offset, true) !== 0x04034b50)
        throw bad();
      const start =
        entry.offset +
        30 +
        view.getUint16(entry.offset + 26, true) +
        view.getUint16(entry.offset + 28, true);
      if (start + entry.size > data.length) throw bad();
      const body = data.slice(start, start + entry.size);
      if (entry.method !== 0 && entry.method !== 8) throw bad();
      if (entry.method === 0 && body.length > budget)
        throw new RangeError('teieditor: the file unpacks to more than is allowed');
      const out =
        entry.method === 0
          ? body
          : await pump(body, new DecompressionStream('deflate-raw'), budget);
      budget -= out.length;
      return out;
    },
  };
}
