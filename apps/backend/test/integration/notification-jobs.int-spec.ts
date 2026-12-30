import { randomUUID } from 'node:crypto';
import { BullModule, getQueueToken } from '@nestjs/bullmq';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Queue } from 'bullmq';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import {
  DAILY_ALERTS_PATTERN,
  DAILY_ALERTS_SCHEDULER,
  DEFAULT_JOB_OPTIONS,
  NOTIFICATIONS_QUEUE,
  NotificationJob,
} from '../../src/infrastructure/queue/queue.constants.js';
import { redisOptionsFromUrl } from '../../src/infrastructure/redis/redis.config.js';
import { NotificationProcessor } from '../../src/jobs/notifications/notification.processor.js';
import { NotificationScheduler } from '../../src/jobs/notifications/notification.scheduler.js';
import { AlertsService } from '../../src/modules/notifications/alerts.service.js';

/**
 * Phase 9.2 against the real Redis from .env, in a throwaway key prefix
 * that is deleted afterwards. Alerts and users are faked: this checks the
 * queue (scheduling, fan-out, de-duplication, retries), not the alerts.
 */
const redisUrl = process.env.REDIS_URL;
const users = [{ id: 'user-a' }, { id: 'user-b' }];
const evaluate = vi.fn();
const findMany = vi.fn();

let app: INestApplication;
let queue: Queue;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [
      BullModule.forRoot({
        connection: redisOptionsFromUrl(redisUrl!),
        prefix: `spendsense-it-${randomUUID()}`,
        // Fast retries for the test; the rest as in production.
        defaultJobOptions: {
          ...DEFAULT_JOB_OPTIONS,
          backoff: { type: 'fixed', delay: 200 },
        },
      }),
      BullModule.registerQueue({ name: NOTIFICATIONS_QUEUE }),
    ],
    providers: [
      NotificationProcessor,
      NotificationScheduler,
      { provide: AlertsService, useValue: { evaluate } },
      { provide: PrismaService, useValue: { user: { findMany } } },
    ],
  }).compile();
  app = moduleRef.createNestApplication();
  await app.init();
  queue = app.get<Queue>(getQueueToken(NOTIFICATIONS_QUEUE));
}, 60000);

afterAll(async () => {
  await queue?.obliterate({ force: true });
  await app?.close();
}, 60000);

beforeEach(() => {
  evaluate.mockReset().mockResolvedValue([]);
  findMany.mockReset().mockResolvedValueOnce(users).mockResolvedValue([]);
});

/** Waits until nothing is waiting, active or delayed. */
async function settled() {
  for (let i = 0; i < 100; i++) {
    const c = await queue.getJobCounts(
      'wait',
      'active',
      'delayed',
      'prioritized',
    );
    if (Object.values(c).every((n) => n === 0)) return;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('queue did not settle');
}

describe.skipIf(!redisUrl)('Notification jobs on Redis (Phase 9.2)', () => {
  it('9.2.4 registers one daily schedule, however often the app starts', async () => {
    const scheduler = app.get(NotificationScheduler);
    await scheduler.schedule();
    await scheduler.schedule();
    const schedulers = await queue.getJobSchedulers();
    expect(schedulers).toHaveLength(1);
    expect(schedulers[0]).toMatchObject({
      key: DAILY_ALERTS_SCHEDULER,
      pattern: DAILY_ALERTS_PATTERN,
      tz: 'Africa/Accra',
      name: NotificationJob.EVALUATE_ALL,
    });
    await queue.removeJobScheduler(DAILY_ALERTS_SCHEDULER);
  });

  it('9.2.3 the daily run evaluates every user once, even if it runs twice', async () => {
    await queue.add(NotificationJob.EVALUATE_ALL, {});
    await settled();
    findMany.mockResolvedValueOnce(users);
    await queue.add(NotificationJob.EVALUATE_ALL, {});
    await settled();
    expect(evaluate.mock.calls.map(([id]) => id).sort()).toEqual([
      'user-a',
      'user-b',
    ]);
  }, 60000);

  it('9.2.6 a failing job is retried, and one that keeps failing is kept for inspection', async () => {
    evaluate.mockImplementation((id: string) =>
      id === 'flaky' && evaluate.mock.calls.length === 1
        ? Promise.reject(new Error('database busy'))
        : id === 'broken'
          ? Promise.reject(new Error('always fails'))
          : Promise.resolve([]),
    );
    const flaky = await queue.add(NotificationJob.EVALUATE_USER, {
      userId: 'flaky',
    });
    await settled();
    expect(await (await queue.getJob(flaky.id!))?.getState()).toBe('completed');
    expect(evaluate).toHaveBeenCalledTimes(2);

    const broken = await queue.add(NotificationJob.EVALUATE_USER, {
      userId: 'broken',
    });
    await settled();
    const failed = await queue.getFailed();
    expect(failed.map((j) => j.id)).toEqual([broken.id]);
    expect(failed[0]).toMatchObject({
      attemptsMade: 3,
      failedReason: 'always fails',
      data: { userId: 'broken' },
    });
  }, 60000);
});
