import {
  InjectQueue,
  OnWorkerEvent,
  Processor,
  WorkerHost,
} from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { type Job, Queue, UnrecoverableError } from 'bullmq';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import {
  NOTIFICATIONS_QUEUE,
  NotificationJob,
  WORKER_OPTIONS,
} from '../../infrastructure/queue/queue.constants.js';
import { AlertsService } from '../../modules/notifications/alerts.service.js';

const PAGE_SIZE = 500;

/**
 * Runs alert evaluation in the background (Tasks 9.2.3-9.2.4). Both jobs
 * are safe to repeat: per-user job ids are unique per day, and each alert
 * has its own unique key (9.2.5).
 */
@Processor(NOTIFICATIONS_QUEUE, WORKER_OPTIONS)
export class NotificationProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationProcessor.name);

  constructor(
    private readonly alerts: AlertsService,
    private readonly prisma: PrismaService,
    @InjectQueue(NOTIFICATIONS_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async process(job: Job): Promise<{ queued: number } | { created: number }> {
    switch (job.name) {
      case NotificationJob.EVALUATE_ALL:
        return { queued: await this.queueEveryUser(new Date(job.timestamp)) };
      case NotificationJob.EVALUATE_USER: {
        const { userId } = job.data as { userId: string };
        const created = await this.alerts.evaluate(userId);
        return { created: created.length };
      }
      default:
        throw new UnrecoverableError(`Unknown notification job: ${job.name}`);
    }
  }

  /** One job per user with at least one account, in pages. */
  private async queueEveryUser(at: Date): Promise<number> {
    const day = at.toISOString().slice(0, 10);
    let queued = 0;
    let cursor: string | undefined;
    for (;;) {
      const users = await this.prisma.user.findMany({
        where: { accounts: { some: {} } },
        select: { id: true },
        orderBy: { id: 'asc' },
        take: PAGE_SIZE,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      if (users.length === 0) return queued;
      await this.queue.addBulk(
        users.map(({ id }) => ({
          name: NotificationJob.EVALUATE_USER,
          data: { userId: id },
          opts: { jobId: `alerts-${id}-${day}` },
        })),
      );
      queued += users.length;
      cursor = users[users.length - 1].id;
    }
  }

  /** Task 9.2.6: retries are warnings; a final failure is an error and the job is kept. */
  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, error: Error): void {
    const final =
      error instanceof UnrecoverableError ||
      !job ||
      job.attemptsMade >= (job.opts.attempts ?? 1);
    const what = `Job ${job?.name ?? 'unknown'} (${job?.id ?? '?'})`;
    if (final) {
      this.logger.error(
        `${what} failed after ${job?.attemptsMade ?? 0} attempt(s) and is kept for inspection: ${error.message}`,
      );
    } else {
      this.logger.warn(`${what} failed, will retry: ${error.message}`);
    }
  }
}
