'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import { renderInlineScript } from '#inline-script';
import { resolveAdapter } from '../adapters/index';
import { DefaultThemeContext, type ThemeContext } from '../core/context';
import { ensureCursorTracker } from '../core/cursor-tracker';
import { isDom } from '../core/env';
import { createStore, type ThemeStore } from '../core/store';
import { resolveProps, resolveStorageConfig, type ThemeProviderProps } from './props';

/**
 * Mount in a layout effect in the browser so a client-rendered app (no SSR, so
 * no inline script) applies the theme before the first paint rather than one
 * frame after it. On a server there is nothing to mount, and React 18 warns
 * about layout effects there, so fall back to `useEffect`.
 */
const useMountEffect = isDom() ? useLayoutEffect : useEffect;

export interface ThemeProviderState {
  Context: ThemeContext;
  store: ThemeStore;
  /** The anti-FOUC `<script>`, or `null` when `noScript` is set. */
  renderScript: () => React.JSX.Element | null;
}

/**
 * Everything the Next.js and the generic provider share: building the store
 * once, mounting it, syncing the props that may change at runtime, and
 * rendering the inline script. The two providers differ only in *where* they
 * put the script.
 */
export function useThemeProvider(props: ThemeProviderProps): ThemeProviderState {
  const config = resolveProps(props);
  const storageConfig = resolveStorageConfig(props.storage, props.storageKey, props.cookieOptions);

  const storeRef = useRef<ThemeStore | null>(null);
  // NOTE: `storeRef.current === null` — NOT `!storeRef.current`.
  // React Compiler's ValidateNoRefAccessInRender treats a `!ref.current` unary
  // read during render as an error ("Cannot access refs during render") and
  // bails on the whole component, but explicitly allows the lazy-init guard
  // written as a comparison against null. Same behaviour, compiler-clean.
  if (storeRef.current === null) {
    storeRef.current = createStore({
      ...config,
      storage: resolveAdapter({ ...storageConfig, onStorageError: props.onStorageError }),
    });
  }
  const store = storeRef.current;

  useMountEffect(() => {
    store.mount();
    ensureCursorTracker();
    return () => store.unmount();
  }, [store]);

  // Sync the props that may change at runtime into the store, which is built
  // once. Limited to props that don't invalidate the inline script. No
  // dependency list: `update()` compares by value, and inline `onChange` or
  // `value` props would defeat one anyway.
  useEffect(() => {
    store.update(config);
  });

  return {
    Context: props.themeContext ?? DefaultThemeContext,
    store,
    renderScript: () => renderInlineScript(props, storageConfig),
  };
}
