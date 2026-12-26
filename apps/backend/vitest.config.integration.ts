import { defineConfig } from 'vitest/config';

// Integration tests run against the real development database from .env.
// Every test runs inside a transaction that is rolled back (see db-helpers).
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/integration/**/*.int-spec.ts'],
    setupFiles: ['dotenv/config'],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
