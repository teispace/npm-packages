import { hasWindowEvents, webStorage } from '../core/env';
import { safeAdapter } from './safe';
import type { AdapterOptions, StorageAdapter } from './types';

/** Read and write one Web Storage area. */
export function webStorageAdapter(
  name: 'localStorage' | 'sessionStorage',
  { key, onStorageError }: AdapterOptions,
): StorageAdapter {
  return safeAdapter(
    key,
    onStorageError,
    () => webStorage(name)?.getItem(key) ?? null,
    (value) => webStorage(name)?.setItem(key, value),
  );
}

/** Call `cb` when another tab changes `key` in localStorage. */
export function subscribeStorage(key: string, cb: (value: string | null) => void): () => void {
  if (!hasWindowEvents()) return () => {};
  const handler = (e: StorageEvent): void => {
    // A null key means the whole area was cleared.
    if (!e.key || e.key === key) cb(e.newValue);
  };
  window.addEventListener('storage', handler);
  return () => window.removeEventListener('storage', handler);
}
