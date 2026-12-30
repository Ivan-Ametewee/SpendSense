import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // A booted app's first request can exceed 5 s on a loaded machine.
    testTimeout: 15_000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL:
        'postgresql://postgres:postgres@localhost:5432/spendsense_test',
      SUPABASE_URL: 'https://test.supabase.co',
      JWT_ISSUER: 'https://test.supabase.co/auth/v1',
      // Blank wins over .env's real Redis; empty counts as not configured.
      REDIS_URL: '',
    },
  },
});
