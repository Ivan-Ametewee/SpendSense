import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL:
        'postgresql://postgres:postgres@localhost:5432/spendsense_test',
      SUPABASE_URL: 'https://test.supabase.co',
      JWT_ISSUER: 'https://test.supabase.co/auth/v1',
    },
  },
});
