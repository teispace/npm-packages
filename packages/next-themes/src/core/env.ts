/**
 * Environment probes that work on Node 25+, where `window === globalThis`
 * and `localStorage` exists as a partial Web Storage shim. A plain
 * `typeof window === 'undefined'` guard passes there and the next call throws
 * (upstream next-themes #389), so each probe asks for the capability it needs.
 */

/** True where reading the DOM is safe: a browser, jsdom or happy-dom. */
export function isDom(): boolean {
  return typeof document !== 'undefined' && typeof document.querySelector === 'function';
}

/** True if `window.matchMedia` is callable. */
export function hasMatchMedia(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function';
}

/** Evaluate a media query; `false` where media queries are missing or throw. */
export function matchesMedia(query: string): boolean {
  try {
    return window.matchMedia(query).matches;
  } catch {
    return false;
  }
}

/** True if the user asked the OS for reduced motion. */
export function prefersReducedMotion(): boolean {
  return matchesMedia('(prefers-reduced-motion: reduce)');
}

/**
 * The named Web Storage area, or `null` if it is not a usable one.
 *
 * Node 22+ defines a `localStorage` getter on globalThis that prints an
 * ExperimentalWarning when touched, so never read the global without a
 * document. Reading it can also throw (sandboxed iframes, blocked storage).
 */
export function webStorage(name: 'localStorage' | 'sessionStorage'): Storage | null {
  if (!isDom()) return null;
  try {
    const area = globalThis[name];
    return typeof area.getItem === 'function' && typeof area.setItem === 'function' ? area : null;
  } catch {
    return null;
  }
}

export function hasLocalStorage(): boolean {
  return !!webStorage('localStorage');
}

export function hasSessionStorage(): boolean {
  return !!webStorage('sessionStorage');
}

/** True if `document.cookie` can be read (it throws in sandboxed iframes). */
export function hasDocumentCookie(): boolean {
  try {
    return typeof document.cookie === 'string';
  } catch {
    return false;
  }
}

/** True if window-level events can be subscribed to. */
export function hasWindowEvents(): boolean {
  return typeof window !== 'undefined' && typeof window.addEventListener === 'function';
}
