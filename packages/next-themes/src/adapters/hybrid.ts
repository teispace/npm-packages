import { cookieAdapter } from './cookie';
import { localAdapter } from './local';
import type { AdapterFactory, StorageAdapter } from './types';

/**
 * Hybrid adapter: cookie is authoritative on read (so the server can see
 * the same value the client just wrote and render zero-flash SSR), while
 * localStorage acts as a secondary mirror for cross-tab `storage` events
 * and as a fallback when the cookie is missing.
 *
 * Heals divergence on read. If the cookie is absent but localStorage has
 * a value (cookie expired, blocked by a privacy heuristic, lost in a CDN
 * rewrite, etc.), the value is written back to the cookie so the server
 * picks it up on the next request. This is what fixes the classic
 * "dark → light → dark" flicker: previously, cookie miss → script picks
 * default → mount reads localStorage → flips. Now the cookie is
 * eagerly repaired on first hydration so subsequent paints are stable.
 */
export const hybridAdapter: AdapterFactory = (opts): StorageAdapter => {
  // Both adapters catch and report their own failures, so one failing
  // channel never stops the other.
  const cookie = cookieAdapter(opts);
  const local = localAdapter(opts);
  return {
    get() {
      let value = cookie.get();
      if (value === null) {
        value = local.get();
        // Heal divergence: re-seed the cookie so the server sees what the
        // client remembers.
        if (value !== null) cookie.set(value);
      }
      return value;
    },
    set(value) {
      cookie.set(value);
      local.set(value);
    },
    subscribe: local.subscribe,
  };
};
