import type { CookieOptions, StorageMode } from '../core/types';
import { cookieAdapter } from './cookie';
import { hybridAdapter } from './hybrid';
import { localAdapter } from './local';
import { sessionAdapter } from './session';
import type { AdapterOptions, StorageAdapter } from './types';

export { readCookieFromString, serializeCookie } from './cookie';
export type { AdapterFactory, AdapterOptions, StorageAdapter } from './types';
export { cookieAdapter, hybridAdapter, localAdapter, sessionAdapter };

export interface ResolveAdapterOptions {
  mode: StorageMode;
  key: string;
  cookieOptions?: CookieOptions;
  /** Forwarded to every adapter; see {@link AdapterOptions.onStorageError}. */
  onStorageError?: AdapterOptions['onStorageError'];
}

export function resolveAdapter(opts: ResolveAdapterOptions): StorageAdapter {
  const { mode, key, cookieOptions, onStorageError } = opts;
  const adapterOpts: AdapterOptions = {
    key,
    cookie: { ...cookieOptions, name: cookieOptions?.name ?? key },
    onStorageError,
  };
  switch (mode) {
    case 'cookie':
      return cookieAdapter(adapterOpts);
    case 'hybrid':
      return hybridAdapter(adapterOpts);
    case 'local':
      return localAdapter(adapterOpts);
    case 'session':
      return sessionAdapter(adapterOpts);
    default:
      return { get: () => null, set: () => {} };
  }
}
