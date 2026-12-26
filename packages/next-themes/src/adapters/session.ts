import type { AdapterFactory } from './types';
import { webStorageAdapter } from './web-storage';

export const sessionAdapter: AdapterFactory = (opts) => webStorageAdapter('sessionStorage', opts);
