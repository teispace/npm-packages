import { isDom } from '../core/env';
import type { CookieOptions } from '../core/types';
import { safeAdapter } from './safe';
import type { AdapterFactory, StorageAdapter } from './types';

export function readCookieFromString(cookie: string, name: string): string | null {
  if (!cookie) return null;
  // Browsers join with '; ', but a hand-built or proxied Cookie header may use
  // ';' alone or extra spaces.
  const parts = cookie.split(/;\s*/);
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    if (part.substring(0, eq).trim() === name) {
      const raw = part.substring(eq + 1);
      if (!raw) return null;
      try {
        return decodeURIComponent(raw);
      } catch (_e) {
        return raw;
      }
    }
  }
  return null;
}

/** RFC 6265 §4.1.1: a cookie name is an RFC 7230 `token`. */
const COOKIE_NAME = /^[\w!#$%&'*+.^`|~-]+$/;

function invalid(label: string, value: string, rule: string): never {
  throw new Error(`[@teispace/next-themes] invalid cookie ${label} '${value}': ${rule}`);
}

/**
 * Reject a bad name up front: a malformed `Set-Cookie` is otherwise dropped by
 * the browser with no indication.
 */
function assertCookieName(name: string): void {
  if (!COOKIE_NAME.test(name)) invalid('name', name, 'use a non-empty RFC 6265 token');
}

/**
 * `path` and `domain` cannot contain control characters (header injection) or
 * `;` (it would end the attribute early). Compared by code point so the source
 * holds no control characters.
 */
function assertHeaderValue(label: string, value: string): void {
  for (const char of value) {
    if (char < ' ' || char === '\x7f' || char === ';') {
      invalid(label, value, "no control characters or ';'");
    }
  }
}

export function serializeCookie(name: string, value: string, options: CookieOptions = {}): string {
  const { maxAge = 31_536_000 /* 1 year */, path = '/', sameSite = 'lax', domain } = options;
  assertCookieName(name);
  assertHeaderValue('path', path);
  let cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${maxAge}; Path=${path}; SameSite=${sameSite[0]?.toUpperCase()}${sameSite.slice(1)}`;
  if (domain) {
    assertHeaderValue('domain', domain);
    cookie += `; Domain=${domain}`;
  }
  // `Secure` defaults to on over HTTPS, so the cookie is never sent in
  // cleartext on an otherwise-secure site. A server has no `location`; its
  // callers (`setThemeCookie`/`writeThemeCookie`) pass `secure` explicitly.
  if (options.secure ?? globalThis.location?.protocol === 'https:') cookie += '; Secure';
  return cookie;
}

export const cookieAdapter: AdapterFactory = ({ cookie, onStorageError }): StorageAdapter => {
  const { name, ...rest } = cookie;
  // Validate eagerly so a misconfigured cookie name throws at provider mount
  // (with a clear stack), not silently on every theme write.
  assertCookieName(name);
  return safeAdapter(
    name,
    onStorageError,
    () => (isDom() ? readCookieFromString(document.cookie, name) : null),
    (value) => {
      if (isDom()) document.cookie = serializeCookie(name, value, rest);
    },
  );
};
