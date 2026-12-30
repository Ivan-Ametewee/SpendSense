import { Logger } from '@nestjs/common';
import { type Job, type Queue, UnrecoverableError } from 'bullmq';
import type { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { NotificationJob } from '../../infrastructure/queue/queue.constants.js';
import type { AlertsService } from '../../modules/notifications/alerts.service.js';
import { NotificationProcessor } from './notification.processor.js';

const ids = (n: number, from = 0) =>
  Array.from({ length: n }, (_, i) => ({
    id: `u${String(from + i).padStart(4, '0')}`,
  }));

function setup(pages: { id: string }[][] = []) {
  const findMany = vi.fn();
  for (const page of pages) findMany.mockResolvedValueOnce(page);
  findMany.mockResolvedValue([]);
  const alerts = { evaluate: vi.fn().mockResolvedValue([{}, {}]) };
  const queue = { addBulk: vi.fn().mockResolvedValue([]) };
  const processor = new NotificationProcessor(
    alerts as unknown as AlertsService,
    { user: { findMany } } as unknown as PrismaService,
    queue as unknown as Queue,
  );
  return { processor, findMany, alerts, queue };
}

const job = (name: string, data: unknown = {}, extra: Partial<Job> = {}) =>
  ({
    name,
    data,
    id: '1',
    timestamp: Date.parse('2026-12-30T06:00:00Z'),
    attemptsMade: 1,
    opts: { attempts: 3 },
    ...extra,
  }) as unknown as Job;

describe('NotificationProcessor', () => {
  it('evaluates one user and reports how many alerts were created', async () => {
    const { processor, alerts } = setup();
    await expect(
      processor.process(job(NotificationJob.EVALUATE_USER, { userId: 'u1' })),
    ).resolves.toEqual({ created: 2 });
    expect(alerts.evaluate).toHaveBeenCalledWith('u1');
  });

  it('queues every user with accounts, page by page, with one job id per user per day', async () => {
    const { processor, findMany, queue } = setup([ids(500), ids(2, 500)]);
    await expect(
      processor.process(job(NotificationJob.EVALUATE_ALL)),
    ).resolves.toEqual({ queued: 502 });
    expect(findMany).toHaveBeenCalledTimes(3);
    expect(findMany.mock.calls[0][0]).toMatchObject({
      where: { accounts: { some: {} } },
      take: 500,
    });
    expect(findMany.mock.calls[1][0]).toMatchObject({
      cursor: { id: 'u0499' },
      skip: 1,
    });
    expect(queue.addBulk.mock.calls[1][0]).toEqual([
      {
        name: NotificationJob.EVALUATE_USER,
        data: { userId: 'u0500' },
        opts: { jobId: 'alerts-u0500-2026-12-30' },
      },
      {
        name: NotificationJob.EVALUATE_USER,
        data: { userId: 'u0501' },
        opts: { jobId: 'alerts-u0501-2026-12-30' },
      },
    ]);
  });

  it('queues nothing when there are no users', async () => {
    const { processor, queue } = setup();
    await expect(
      processor.process(job(NotificationJob.EVALUATE_ALL)),
    ).resolves.toEqual({ queued: 0 });
    expect(queue.addBulk).not.toHaveBeenCalled();
  });

  it('fails an unknown job without retrying it', async () => {
    const { processor } = setup();
    await expect(processor.process(job('nope'))).rejects.toBeInstanceOf(
      UnrecoverableError,
    );
  });

  it('logs a retryable failure as a warning and the last one as an error', () => {
    const { processor } = setup();
    const warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => {});
    const error = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});
    processor.onFailed(job('evaluate-user'), new Error('db down'));
    expect(warn).toHaveBeenCalledWith(
      'Job evaluate-user (1) failed, will retry: db down',
    );
    processor.onFailed(
      job('evaluate-user', {}, { attemptsMade: 3 }),
      new Error('db down'),
    );
    expect(error).toHaveBeenCalledWith(
      'Job evaluate-user (1) failed after 3 attempt(s) and is kept for inspection: db down',
    );
    processor.onFailed(job('x'), new UnrecoverableError('bad job'));
    expect(error).toHaveBeenLastCalledWith(
      'Job x (1) failed after 1 attempt(s) and is kept for inspection: bad job',
    );
  });
});
