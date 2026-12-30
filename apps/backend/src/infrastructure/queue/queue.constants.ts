import type { DefaultJobOptions } from 'bullmq';

/** Queue names (architecture §15.2). */
export const NOTIFICATIONS_QUEUE = 'notifications';

export const NotificationJob = {
  /** Fans out one EVALUATE_USER job per user with accounts. */
  EVALUATE_ALL: 'evaluate-all-users',
  EVALUATE_USER: 'evaluate-user',
} as const;

/** Daily alert run: 06:00 in Ghana. */
export const DAILY_ALERTS_SCHEDULER = 'daily-alerts';
export const DAILY_ALERTS_PATTERN = '0 6 * * *';
export const DAILY_ALERTS_TZ = 'Africa/Accra';

/**
 * Retries with exponential backoff (1, 2, 4 min); finished jobs expire so
 * Redis does not grow; failed jobs stay 14 days for inspection (Task 9.2.6).
 */
export const DEFAULT_JOB_OPTIONS: DefaultJobOptions = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 60_000 },
  removeOnComplete: { age: 24 * 3600, count: 1000 },
  removeOnFail: { age: 14 * 24 * 3600, count: 5000 },
};

/**
 * Worker polling tuned for a metered Redis (Upstash counts every command):
 * an idle worker long-polls for 5 minutes and checks for stalled jobs every
 * 5 minutes, about 600 commands a day instead of about 35,000.
 */
export const WORKER_OPTIONS = {
  concurrency: 2,
  drainDelay: 300,
  stalledInterval: 300_000,
};

/**
 * Background jobs run only where asked: on by default in production, off
 * elsewhere (dev shares the production database and Redis), and never
 * without REDIS_URL. BACKGROUND_JOBS=true|false overrides the default.
 */
export function backgroundJobsEnabled(env: NodeJS.ProcessEnv): boolean {
  if (!env.REDIS_URL) return false;
  if (env.BACKGROUND_JOBS === 'true') return true;
  if (env.BACKGROUND_JOBS === 'false') return false;
  return env.NODE_ENV === 'production';
}

/** Keeps each environment's queues apart in a shared Redis. */
export function queuePrefix(env: NodeJS.ProcessEnv): string {
  return `spendsense-${env.NODE_ENV ?? 'development'}`;
}
