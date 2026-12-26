import { isDom, matchesMedia, prefersReducedMotion } from './env';
import type { Attribute } from './types';

export const DISABLE_TRANSITION_CSS = '*,*::before,*::after{transition:none!important}';

const MEDIA_DARK = '(prefers-color-scheme: dark)';

export function getSystemTheme(): 'light' | 'dark' {
  return matchesMedia(MEDIA_DARK) ? 'dark' : 'light';
}

/**
 * Resolve the target element safely. `document.querySelector` throws a
 * `DOMException` on invalid CSS selectors — catching that keeps a misconfig
 * from crashing `setTheme` forever. Returns `documentElement` as fallback.
 */
export function resolveTarget(target: string): HTMLElement {
  if (!isDom()) {
    return null as unknown as HTMLElement;
  }
  try {
    const found = document.querySelector(target) as HTMLElement | null;
    if (found) return found;
  } catch (_e) {
    /* invalid selector — fall through to documentElement */
  }
  return document.documentElement;
}

export function subscribeSystem(cb: (theme: 'light' | 'dark') => void): () => void {
  try {
    const query = window.matchMedia(MEDIA_DARK);
    const handler = (e: MediaQueryListEvent): void => cb(e.matches ? 'dark' : 'light');
    // Safari < 14 only supports the legacy `addListener`/`removeListener`.
    if (query.addEventListener) {
      query.addEventListener('change', handler);
      return () => query.removeEventListener('change', handler);
    }
    query.addListener(handler);
    return () => query.removeListener(handler);
  } catch {
    return () => {};
  }
}

const tokens = (value: string): string[] => value.split(/\s+/).filter(Boolean);

/**
 * Write the theme to its attribute(s). `applied` is the mapped attribute value
 * and `stale` every value a previous theme may have left behind. Only real
 * differences are written: a remove-then-add round trip can trigger style
 * invalidation even though the result is identical.
 */
export function applyAttribute(
  el: Element,
  attribute: Attribute | Attribute[],
  applied: string,
  stale: string[],
): void {
  for (const attr of [attribute].flat()) {
    if (attr !== 'class') {
      if (el.getAttribute(attr) !== applied) el.setAttribute(attr, applied);
      continue;
    }
    const wanted = tokens(applied);
    for (const c of stale.flatMap(tokens)) {
      if (!wanted.includes(c) && el.classList.contains(c)) el.classList.remove(c);
    }
    for (const c of wanted) {
      if (!el.classList.contains(c)) el.classList.add(c);
    }
  }
}

/**
 * Cheap "is the DOM already in the requested state" check. Lets the store
 * skip a no-op apply, which avoids injecting the `disableTransitionOnChange`
 * <style> tag for nothing — itself a flicker source.
 */
export function isAttributeAlreadyApplied(
  el: Element,
  attribute: Attribute | Attribute[],
  applied: string,
): boolean {
  return [attribute]
    .flat()
    .every((attr) =>
      attr === 'class'
        ? tokens(applied).every((c) => el.classList.contains(c))
        : el.getAttribute(attr) === applied,
    );
}

/** The `color-scheme` a theme implies: itself for light and dark, else none. */
export function colorSchemeOf(theme: string): string {
  return theme === 'light' || theme === 'dark' ? theme : '';
}

export function applyColorScheme(el: HTMLElement, theme: string): void {
  const next = colorSchemeOf(theme);
  // Skip identical writes: each one rewrites the `style` attribute and wakes
  // any observer of it.
  if (el.style.colorScheme !== next) el.style.colorScheme = next;
}

/**
 * Track meta tags WE created so we can remove them cleanly when the user
 * later disables `themeColor`. Without this, removing the prop leaves a
 * stale `<meta name="theme-color">` behind — which on iOS Safari pins the
 * status-bar color to whatever theme was active at the time.
 *
 * We only manage tags we own. A tag the developer hand-rolled in their
 * `<head>` is left untouched.
 */
const OWNED_MARKER = 'data-teispace-themes';

export function applyThemeColor(
  theme: string,
  resolvedTheme: string,
  themeColor: string | Record<string, string> | null | undefined,
): void {
  if (!isDom()) return;
  const color = !themeColor
    ? null
    : typeof themeColor === 'string'
      ? themeColor
      : (themeColor[resolvedTheme] ?? themeColor[theme] ?? null);

  let meta = document.querySelector<HTMLMetaElement>(`meta[name="theme-color"][${OWNED_MARKER}]`);
  if (!color) {
    // Theme color disabled (or no mapping for the current theme). Remove our
    // owned tag if any; never touch a hand-authored one.
    if (meta) meta.remove();
    return;
  }
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.setAttribute(OWNED_MARKER, '');
    document.head.appendChild(meta);
  }
  if (meta.getAttribute('content') !== color) meta.setAttribute('content', color);
}

/**
 * Add a stylesheet to the document and return a function that removes it.
 *
 * A strict `style-src` CSP (no `'unsafe-inline'`) blocks a script-created
 * `<style>` element unless it carries the page nonce — upstream next-themes
 * issue #303. A constructable stylesheet adopted through
 * `document.adoptedStyleSheets` is CSSOM, which `style-src` does not govern, so
 * it works under any policy and needs no nonce. Engines without constructable
 * stylesheets get a `<style>` stamped with `nonce`, which a nonce-based policy
 * accepts.
 */
export function injectStyle(css: string, nonce?: string): () => void {
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    return () => {
      // Read the live list at removal time: anything else may have adopted
      // or dropped sheets in between, and a stale copy would undo that.
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
    };
  } catch {
    const style = document.createElement('style');
    style.setAttribute(OWNED_MARKER, '');
    if (nonce) style.nonce = nonce;
    style.textContent = css;
    document.head.appendChild(style);
    return () => style.remove();
  }
}

export function disableTransition(
  value: string | true,
  respectReducedMotion: boolean,
  nonce?: string,
): () => void {
  if (!isDom() || (respectReducedMotion && prefersReducedMotion())) return () => {};
  const removeStyle = injectStyle(value === true ? DISABLE_TRANSITION_CSS : value, nonce);
  if (document.body) void getComputedStyle(document.body).opacity;
  return () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const remove = (): void => {
      if (timer === undefined) return;
      clearTimeout(timer);
      timer = undefined;
      removeStyle();
    };
    // The two RAFs guarantee the no-transition style survives the frame where
    // the theme attribute is applied. But RAF is throttled (or never fires) in
    // a backgrounded/inactive tab — without a fallback the style would linger,
    // disabling *all* CSS transitions site-wide until the tab is refocused.
    // Race a timeout so removal is guaranteed regardless of frame scheduling.
    timer = setTimeout(remove, 120);
    requestAnimationFrame(() => requestAnimationFrame(remove));
  };
}
