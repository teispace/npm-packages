import type { AdapterFactory } from './types';
import { subscribeStorage, webStorageAdapter } from './web-storage';

export const localAdapter: AdapterFactory = (opts) => ({
  ...webStorageAdapter('localStorage', opts),
  subscribe: (cb) => subscribeStorage(opts.key, cb),
});
