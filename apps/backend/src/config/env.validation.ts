import { z } from 'zod';

const optionalString = z.string().min(1).optional();

export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  API_PREFIX: z.string().min(1).default('api/v1'),

  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  DIRECT_URL: z.url({ protocol: /^postgres(ql)?$/ }).optional(),

  SUPABASE_URL: z.url(),
  SUPABASE_ANON_KEY: optionalString,
  SUPABASE_SERVICE_ROLE_KEY: optionalString,
  JWT_ISSUER: optionalString,
  JWT_AUDIENCE: z.string().min(1).default('authenticated'),

  REDIS_URL: z.url({ protocol: /^rediss?$/ }).optional(),
  BACKGROUND_JOBS: z.enum(['true', 'false']).optional(),

  OPENROUTER_API_KEY: optionalString,
  OPENROUTER_MODEL: optionalString,
  OPENROUTER_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),

  FIREBASE_PROJECT_ID: optionalString,
  FIREBASE_CLIENT_EMAIL: optionalString,
  FIREBASE_PRIVATE_KEY: optionalString,
});

export type Env = z.infer<typeof envSchema>;

/** Validates environment variables at startup; throws a readable error listing every problem. */
export function validateEnv(config: Record<string, unknown>): Env {
  // Treat empty strings (e.g. `KEY=` copied from .env.example) as unset.
  const cleaned = Object.fromEntries(
    Object.entries(config).filter(([, value]) => value !== ''),
  );
  const result = envSchema.safeParse(cleaned);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(
      `Invalid environment configuration:\n${problems}\n` +
        'Copy apps/backend/.env.example to .env and set the missing values.',
    );
  }
  return result.data;
}
