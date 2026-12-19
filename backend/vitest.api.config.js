import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/api/**/*.test.js'],
    setupFiles: ['./tests/setup.js'],
    restoreMocks: true,
    testTimeout: 15_000,
  },
});
