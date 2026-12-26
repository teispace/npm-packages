import { defineConfig } from 'vitest/config';
import { withThresholds } from '../../vitest.coverage';

export default defineConfig({
  test: {
    include: ['__tests__/**/*.test.ts', '__tests__/**/*.test.tsx'],
    coverage: withThresholds({ lines: 50, branches: 41, functions: 51, statements: 49 }),
  },
});
