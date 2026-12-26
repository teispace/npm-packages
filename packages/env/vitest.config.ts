import { defineConfig } from 'vitest/config';
import { coverageConfig, withThresholds } from '../../vitest.coverage';

export default defineConfig({
  test: {
    include: ['__tests__/**/*.test.ts'],
    // Env logic is runtime-agnostic and has no DOM; the Node environment is
    // both faster and a more faithful target than jsdom here.
    environment: 'node',
    globals: true,
    coverage: {
      ...withThresholds({ lines: 93, branches: 88, functions: 97, statements: 92 }),
      // The tests run the command line as its own process, which v8 does not see.
      exclude: [...(coverageConfig.exclude ?? []), 'src/cli.ts'],
    },
  },
});
