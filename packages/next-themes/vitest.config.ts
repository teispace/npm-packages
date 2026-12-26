import { defineConfig } from 'vitest/config';
import { withThresholds } from '../../vitest.coverage';

export default defineConfig({
  resolve: {
    alias: {
      // package.json maps this to dist/, which tests must not depend on.
      '#inline-script': new URL('./src/providers/inline-script.tsx', import.meta.url).pathname,
    },
  },
  test: {
    include: ['__tests__/**/*.test.ts', '__tests__/**/*.test.tsx'],
    environment: 'jsdom',
    globals: true,
    setupFiles: ['__tests__/setup.ts'],
    coverage: withThresholds({ lines: 92, branches: 86, functions: 91, statements: 91 }),
  },
});
