import { getLastPointerPosition } from './cursor-tracker';
import { injectStyle } from './dom';
import { isDom, prefersReducedMotion } from './env';
import type { TransitionConfig, TransitionOptions, TransitionOrigin } from './types';

export interface ResolvedTransition {
  css: string;
  duration: number;
  /**
   * A second view-transition type naming the resolved theme (e.g. `'dark'`), so
   * CSS can distinguish "switching to dark" from "switching to light" without
   * reading any attribute.
   */
  typeName: string;
}

/** Normalize any shorthand into a full options object, or `null` if disabled. */
function toOptions(config: TransitionConfig | undefined): TransitionOptions | null {
  if (!config || config === 'none') return null;
  if (config === true) return { type: 'fade' };
  if (typeof config === 'string') return { type: config };
  if (config.type === 'none') return null;
  return config;
}

/** The reveal's origin: an explicit point, the last pointer position, or the viewport centre. */
function resolveOrigin(origin: TransitionOrigin | undefined): { x: number; y: number } {
  if (typeof origin === 'object') return origin;
  return (
    (origin !== 'center' && getLastPointerPosition()) ||
    (isDom() ? { x: innerWidth / 2, y: innerHeight / 2 } : { x: 512, y: 384 })
  );
}

export function resolveTransition(
  config: TransitionConfig | undefined,
  respectReducedMotion: boolean,
  /** The concrete theme being switched to; surfaced as a view-transition type. */
  typeName = 'theme',
): ResolvedTransition | null {
  const opts = toOptions(config);
  if (!opts) return null;

  if (respectReducedMotion && prefersReducedMotion()) return null;

  const { type = 'fade', duration = 250, easing = 'ease' } = opts;
  let { css } = opts;
  if (!css) {
    if (type === 'fade') {
      css = `::view-transition-old(root),::view-transition-new(root){animation-duration: ${duration}ms;animation-timing-function: ${easing}}`;
    } else if (type === 'circular') {
      const { x, y } = resolveOrigin(opts.origin);
      const at = `at ${x}px ${y}px`;
      css = `::view-transition-old(root),::view-transition-new(root){animation: none;z-index: 1;mix-blend-mode: normal}::view-transition-new(root){animation: teispace-theme-reveal ${duration}ms ${easing} both;z-index: 2}@keyframes teispace-theme-reveal{from{clip-path: circle(0 ${at})}to{clip-path: circle(150vmax ${at})}}`;
    } else {
      return null;
    }
  }
  return { css, duration, typeName };
}

interface ViewTransitionHandle {
  ready?: Promise<void>;
  finished?: Promise<void>;
  updateCallbackDone?: Promise<void>;
  skipTransition?: () => void;
}

/**
 * Both call shapes of the API. The callback form is View Transitions level 1;
 * the options form (level 2) adds `types`, which stamps the transition so CSS
 * can target it with `:active-view-transition-type()`.
 */
type StartViewTransitionFn = (
  cbOrOptions:
    | (() => void | Promise<void>)
    | { update: () => void | Promise<void>; types?: string[] },
) => ViewTransitionHandle | undefined;

/** The transition type we stamp on every theme change. */
const VT_TYPE = 'theme';

/**
 * Whether the engine supports View Transition *types*.
 *
 * Detected via `:active-view-transition-type()` selector support rather than
 * the arity of `startViewTransition`, because passing an options object to an
 * engine that only implements level 1 does not throw — it silently treats the
 * object as the callback and the transition never runs. Selector support is the
 * honest proxy for "this engine understands types", and it is exactly what a
 * consumer would write CSS against.
 *
 * Cross-browser as of 2026 (Chrome/Edge 125, Safari 18.2, Firefox 147).
 */
let typesSupported: boolean | undefined;
function supportsTransitionTypes(): boolean {
  // Engine capability never changes within a page, so probe once.
  typesSupported ??=
    typeof CSS !== 'undefined' && !!CSS.supports?.('selector(:active-view-transition-type(theme))');
  return typesSupported;
}

/** Test-only: forget the cached capability probe. */
export function resetTransitionSupportCache(): void {
  typesSupported = undefined;
}

/**
 * Run `apply()` wrapped in a View Transition if supported; otherwise apply
 * synchronously. The transition CSS is injected into `<head>` for the
 * duration of the animation and torn down afterwards.
 */
export function startViewTransition(
  apply: () => void,
  transition: ResolvedTransition,
  nonce?: string,
): void {
  const d = document as unknown as { startViewTransition?: StartViewTransitionFn };
  if (typeof d.startViewTransition !== 'function') {
    apply();
    return;
  }

  // Each call owns its own stylesheet, so rapid successive switches or nested
  // providers don't collide. `injectStyle` keeps this working under a strict
  // `style-src` CSP. Removing it twice is harmless.
  const cleanup = injectStyle(transition.css, nonce);

  // Stamp the transition with a type when the engine supports it, so consumers
  // can style theme changes from their own stylesheet:
  //
  //   :root(:active-view-transition-type(theme)) &::view-transition-old(root) { ... }
  //
  // We still inject our own <style> for the built-in fade/circular animations;
  // the type is additive and costs nothing when unused.
  const vt = supportsTransitionTypes()
    ? d.startViewTransition({ update: () => apply(), types: [VT_TYPE, transition.typeName] })
    : d.startViewTransition(() => apply());

  if (vt?.finished) vt.finished.then(cleanup, cleanup);
  else setTimeout(cleanup, transition.duration + 50);
}
