import { type DecodedImage, decodeRegistered } from '../verify/image-registry.js';
import { decodePng } from './png.js';

/**
 * Decode an image data URI to RGBA.
 *
 * PNG always works. Other formats work when their decoder is registered, so
 * `import 'teiqr/jpeg'` covers logos as well as scanning. Returns null for
 * anything that cannot be read, which callers report instead of failing.
 */
export const decodeImageUri = (href: string): DecodedImage | null => {
  const match = /^data:image\/([\w.+-]+);base64,(.*)$/is.exec(href.trim());
  if (!match) return null;
  try {
    const bytes =
      typeof atob === 'function'
        ? Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0))
        : new Uint8Array(Buffer.from(match[2], 'base64'));
    return match[1].toLowerCase() === 'png' ? decodePng(bytes) : decodeRegistered(bytes);
  } catch {
    return null;
  }
};

/** What to say about a logo that {@link decodeImageUri} could not read. */
export const UNREADABLE_LOGO =
  "logo (use a PNG data URI, or a JPEG one after `import 'teiqr/jpeg'`)";
