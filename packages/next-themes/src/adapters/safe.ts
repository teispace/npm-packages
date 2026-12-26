import type { AdapterOptions, StorageAdapter } from './types';

/**
 * Wrap raw reads and writes so a storage exception is reported to
 * `onStorageError` and never breaks theming.
 */
export function safeAdapter(
  key: string,
  onStorageError: AdapterOptions['onStorageError'],
  read: () => string | null,
  write: (value: string) => void,
): StorageAdapter {
  return {
    get() {
      try {
        return read();
      } catch (error) {
        onStorageError?.(error, { operation: 'get', key });
        return null;
      }
    },
    set(value) {
      try {
        write(value);
      } catch (error) {
        onStorageError?.(error, { operation: 'set', key });
      }
    },
  };
}
