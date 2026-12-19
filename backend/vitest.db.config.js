import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/database/**/*.test.js'],
    setupFiles: ['./tests/database/setup.js'],
    restoreMocks: true,
    testTimeout: 30_000,
  },
});
