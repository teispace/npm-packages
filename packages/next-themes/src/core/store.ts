import type { StorageAdapter } from '../adapters/types';
import {
  applyAttribute,
  applyColorScheme,
  applyThemeColor,
  colorSchemeOf,
  disableTransition,
  getSystemTheme,
  isAttributeAlreadyApplied,
  resolveTarget,
  subscribeSystem,
} from './dom';
import { hasWindowEvents, isDom } from './env';
import { isKnownTheme, normalizeSelection } from './resolve';
import type {
  Attribute,
  Listener,
  SetThemeAction,
  SetThemeOptions,
  ThemeState,
  TransitionConfig,
} from './types';
import { resolveTransition, startViewTransition } from './view-transition';

export interface StoreOptions {
  themes: string[];
  defaultTheme: string;
  enableSystem: boolean;
  forcedTheme?: string | null;
  initialTheme?: string | null;
  followSystem: boolean;
  attribute: Attribute | Attribute[];
  value?: Record<string, string> | null;
  enableColorScheme: boolean;
  themeColor?: string | Record<string, string> | null;
  disableTransitionOnChange: boolean | string;
  respectReducedMotion: boolean;
  target: string;
  storage: StorageAdapter;
  transition?: TransitionConfig;
  onChange?: (theme: string, resolvedTheme: string) => void;
  /**
   * CSP nonce stamped on any `<style>` the store has to fall back to when the
   * engine lacks constructable stylesheets.
   */
  nonce?: string;
}

/**
 * Subset of `StoreOptions` that the host provider may legitimately change at
 * runtime. Storage backend, attribute, themes list, and target selector are
 * intentionally *not* updateable: they are baked into the inline anti-FOUC
 * script at SSR and changing them post-hydration would create a mismatch.
 *
 * `forcedTheme` is the headline use case — App Router users toggle it per
 * route group (e.g. always-dark marketing pages, always-light dashboards).
 */
export interface UpdatableStoreOptions {
  forcedTheme?: string | null;
  followSystem?: boolean;
  value?: Record<string, string> | null;
  themeColor?: string | Record<string, string> | null;
  transition?: TransitionConfig;
  onChange?: (theme: string, resolvedTheme: string) => void;
  disableTransitionOnChange?: boolean | string;
  respectReducedMotion?: boolean;
}

export interface ThemeStore {
  getState: () => ThemeState;
  /**
   * Stable seeded state for SSR / the hydration render. Pass to
   * `useSyncExternalStore`'s third argument so the server render reflects the
   * cookie-seeded theme rather than an empty placeholder.
   */
  getServerSnapshot: () => ThemeState;
  subscribe: (l: Listener) => () => void;
  setTheme: (theme: SetThemeAction, options?: SetThemeOptions) => void;
  /** Start side-effect subscriptions (system/storage). Idempotent. */
  mount: () => void;
  /** Tear down subscriptions. */
  unmount: () => void;
  /** Sync runtime-mutable provider props into the store. */
  update: (opts: UpdatableStoreOptions) => void;
}

type StringMap = Record<string, string>;

/** Value-equality for the `value` and `themeColor` props (string, map or nothing). */
function sameMapping(a?: string | StringMap | null, b?: string | StringMap | null): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a === 'string' || typeof b === 'string') return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}

/**
 * Which store last wrote its theme to each element. Several providers can
 * target the same element (nested providers, a page-level `forcedTheme`
 * provider inside the root one), and each guards it against drift. Only the
 * last writer restores the theme, so two guards never fight over the element.
 */
const owners = new WeakMap<Element, object>();

/**
 * How many restorations a guard may make inside {@link GUARD_WINDOW_MS}
 * before it gives up. Something rewriting the element in a loop would
 * otherwise keep the guard — and the page — busy forever.
 */
const GUARD_BUDGET = 20;
const GUARD_WINDOW_MS = 1000;

export function createStore(opts: StoreOptions): ThemeStore {
  // `live` holds the options `update()` may change; everything reads them from
  // here so it sees the latest. The destructured ones are baked into the
  // inline script the server already sent, so they are fixed for good.
  const live = { ...opts };
  const {
    themes,
    defaultTheme,
    enableSystem,
    initialTheme,
    attribute,
    enableColorScheme,
    target,
    storage,
    nonce,
  } = opts;

  const allThemes = enableSystem ? [...themes, 'system'] : themes;
  const normalize = (raw: string | null): string =>
    normalizeSelection(raw, themes, defaultTheme, enableSystem);
  const mapped = (theme: string): string => live.value?.[theme] ?? theme;

  // The OS preference. Kept current by the media-query listener once mounted,
  // so a theme switch never has to re-evaluate `matchMedia`.
  let systemTheme: 'light' | 'dark' = 'light';
  let systemSubscribed = false;
  function currentSystemTheme(): 'light' | 'dark' {
    if (!systemSubscribed) systemTheme = getSystemTheme();
    return systemTheme;
  }

  /** The state for a selected theme, given the OS preference. */
  const select = (theme: string, system = currentSystemTheme()): ThemeState => ({
    theme,
    resolvedTheme: theme === 'system' ? system : theme,
    systemTheme: enableSystem ? system : null,
    forcedTheme: live.forcedTheme || null,
    themes: allThemes,
  });

  function compute(stored: string | null, system?: 'light' | 'dark'): ThemeState {
    // A stored value this configuration does not know counts as no value.
    if (!isKnownTheme(stored, themes, enableSystem)) stored = initialTheme ?? defaultTheme;
    if (live.followSystem && enableSystem) stored = 'system';
    return select(normalize(live.forcedTheme || stored), system);
  }

  const initial = (): ThemeState => compute(storage.get());

  // The state the server rendered, for `useSyncExternalStore`'s server-snapshot
  // slot. It must be computed the way the server computes it — from props
  // alone, with no storage and the server's `'light'` system fallback — and
  // NOT from this browser's storage: React hydrates against this value, so a
  // client-side read here (say a localStorage `dark` the server never saw)
  // made the hydration render disagree with the server HTML. React then
  // re-renders with the live snapshot after hydration, which is the correct,
  // warning-free way to reveal a client-only value. Seeding the provider with
  // `initialTheme` from the server cookie makes the two agree from the start.
  // Computed once: React requires a referentially stable snapshot.
  const serverState = compute(null, 'light');
  let state = initial();
  let previousApplied: string | null = null;
  const listeners = new Set<Listener>();
  /** Teardown callbacks while mounted, `null` otherwise. */
  let cleanups: Array<() => void> | null = null;
  const ownerToken = {};

  function apply(skipTransitionDisable?: boolean): void {
    if (!isDom()) return;
    const el = resolveTarget(target);
    const { theme, resolvedTheme } = state;
    const applied = mapped(resolvedTheme);

    // Compare against current DOM state so a no-op apply does not inject
    // the disable-transition <style> needlessly. This is the silent flicker
    // source — every re-apply was inserting + removing a style tag, even
    // when the resolved theme had not changed.
    let restore: (() => void) | undefined;
    if (previousApplied !== applied || !isAttributeAlreadyApplied(el, attribute, applied)) {
      const { disableTransitionOnChange } = live;
      if (!skipTransitionDisable && disableTransitionOnChange) {
        restore = disableTransition(disableTransitionOnChange, live.respectReducedMotion, nonce);
      }
      applyAttribute(el, attribute, applied, [...allThemes.map(mapped), previousApplied ?? '']);
    }
    if (enableColorScheme) applyColorScheme(el, resolvedTheme);
    applyThemeColor(theme, resolvedTheme, live.themeColor);

    previousApplied = applied;
    owners.set(el, ownerToken);
    restore?.();
  }

  function setState(next: ThemeState, skipTransitionDisable?: boolean): void {
    const prev = state;
    // What actually paints is driven by `theme`/`resolvedTheme`. `systemTheme`
    // is user-visible (consumers may surface "OS prefers dark") but does not
    // by itself change the DOM, so a bare systemTheme change should emit
    // without re-applying or firing onChange.
    const domChanged = prev.theme !== next.theme || prev.resolvedTheme !== next.resolvedTheme;
    state = next;
    if (domChanged) apply(skipTransitionDisable);
    if (
      domChanged ||
      prev.systemTheme !== next.systemTheme ||
      prev.forcedTheme !== next.forcedTheme
    ) {
      for (const l of listeners) l(state);
    }
    if (domChanged) live.onChange?.(next.theme, next.resolvedTheme);
  }

  function setTheme(action: SetThemeAction, options?: SetThemeOptions): void {
    if (live.forcedTheme) return;
    // Mirror React's SetStateAction: when given an updater, resolve against
    // the currently-selected theme so consumers can do `setTheme(p => ...)`.
    const theme = typeof action === 'function' ? action(state.theme) : action;
    // Reject unknown values — `'system'` is only valid when `enableSystem`.
    if (!allThemes.includes(theme)) return;

    const doApply = (insideViewTransition?: boolean): void => {
      storage.set(theme);
      // When a View Transition is animating this change, suppress the
      // `disableTransitionOnChange` <style>: that style sets
      // `transition:none!important` on every element and would cancel the very
      // animation the View Transition is performing. VT supersedes it.
      setState(select(theme), insideViewTransition);
    };

    const vt = resolveTransition(
      options?.transition ?? live.transition,
      live.respectReducedMotion,
      // Stamped as a view-transition type (`types: ['theme', 'dark']`), so
      // consumers can write direction-aware CSS.
      select(theme).resolvedTheme,
    );
    if (vt) startViewTransition(() => doApply(true), vt, nonce);
    else doApply();
  }

  function mount(): void {
    if (cleanups) return;
    cleanups = [];
    // Re-read storage on hydration. The inline script already painted the
    // DOM, so on first mount we MUST skip the transition-disable <style>:
    // the script handled FOUC suppression already, and re-injecting a
    // style here is itself a flicker source.
    const before = state;
    setState(initial(), true);
    // Nothing changed; just ensure the DOM matches too (CSR-only path where
    // the script never ran).
    if (before.theme === state.theme && before.resolvedTheme === state.resolvedTheme) apply(true);

    if (enableSystem) {
      cleanups.push(
        subscribeSystem((next) => {
          systemTheme = next;
          // Repaints only when the *selected* theme is `system`; otherwise
          // this just publishes the new systemTheme.
          setState(select(state.theme));
        }),
      );
      // The listener only reports changes, so take a fresh reading now; from
      // here on the cached value is authoritative.
      systemTheme = getSystemTheme();
      systemSubscribed = true;
    }
    guardDom(cleanups);
    const unsubscribe = storage.subscribe?.((raw) => {
      if (!live.forcedTheme) setState(select(normalize(raw)));
    });
    if (unsubscribe) cleanups.push(unsubscribe);
    // bfcache: when the page is restored from back/forward cache, storage
    // may have changed in another tab, and a frozen page can miss the
    // media-query change event entirely. Re-read both and reconcile.
    if (hasWindowEvents()) {
      const onPageShow = (e: PageTransitionEvent): void => {
        if (!e.persisted) return;
        systemTheme = getSystemTheme();
        setState(initial(), true);
      };
      window.addEventListener('pageshow', onPageShow);
      cleanups.push(() => window.removeEventListener('pageshow', onPageShow));
    }
  }

  function unmount(): void {
    for (const cleanup of cleanups ?? []) cleanup();
    cleanups = null;
    systemSubscribed = false;
  }

  /**
   * Re-apply the theme when something else strips it from the target. The
   * classic case is React re-rendering `<html className={…}>` on a client
   * navigation: it rewrites the whole `class` attribute and silently drops the
   * theme class (upstream next-themes #351, #242). Only the attributes the
   * theme owns are observed, and the callback is a no-op unless the DOM has
   * actually drifted, so our own writes never loop.
   */
  function guardDom(teardown: Array<() => void>): void {
    if (!isDom() || typeof MutationObserver !== 'function') return;
    const el = resolveTarget(target);
    let windowStart = 0;
    let restorations = 0;
    const observer = new MutationObserver(() => {
      if (owners.get(el) !== ownerToken) return;
      const scheme = enableColorScheme && colorSchemeOf(state.resolvedTheme);
      if (
        (!scheme || el.style.colorScheme === scheme) &&
        isAttributeAlreadyApplied(el, attribute, mapped(state.resolvedTheme))
      ) {
        return;
      }
      const now = Date.now();
      if (now - windowStart > GUARD_WINDOW_MS) {
        windowStart = now;
        restorations = 0;
      }
      if (++restorations > GUARD_BUDGET) observer.disconnect();
      else apply(true);
    });
    observer.observe(el, {
      attributeFilter: [attribute, enableColorScheme ? 'style' : []].flat(),
    });
    teardown.push(() => observer.disconnect());
  }

  function update(next: UpdatableStoreOptions): void {
    // Providers pass every updatable prop on every render, and consumers
    // routinely pass inline literals (`value={{…}}`, `themeColor={{…}}`), so
    // compare by value: a fresh-but-equal object must not touch the DOM.
    const { value, themeColor, forcedTheme, followSystem } = live;
    // Callers may pass more than the updatable options; the rest were
    // destructured above, so copying them changes nothing.
    Object.assign(live, next);
    if (
      (forcedTheme || null) !== (live.forcedTheme || null) ||
      followSystem !== live.followSystem
    ) {
      // The headline case: a route-group <ThemeProvider forcedTheme="dark">
      // snaps to the forced value on entry and back to the user's choice on
      // exit.
      setState(initial(), true);
    } else if (
      cleanups &&
      !(sameMapping(value, live.value) && sameMapping(themeColor, live.themeColor))
    ) {
      // Same state, new mapping: nudge the DOM.
      apply(true);
    }
  }

  return {
    getState: () => state,
    getServerSnapshot: () => serverState,
    subscribe(l) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    setTheme,
    mount,
    unmount,
    update,
  };
}
