import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Queue } from 'bullmq';
import {
  DAILY_ALERTS_PATTERN,
  DAILY_ALERTS_SCHEDULER,
  DAILY_ALERTS_TZ,
  DEFAULT_JOB_OPTIONS,
  NOTIFICATIONS_QUEUE,
  NotificationJob,
} from '../../infrastructure/queue/queue.constants.js';

/**
 * Registers the daily alert run (Task 9.2.4). The scheduler id is fixed, so
 * every instance and every restart updates the same schedule instead of
 * adding another. Redis being down never blocks startup.
 */
@Injectable()
export class NotificationScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(NotificationScheduler.name);

  constructor(
    @InjectQueue(NOTIFICATIONS_QUEUE) private readonly queue: Queue,
  ) {}

  onApplicationBootstrap(): void {
    void this.schedule().catch((error: Error) =>
      this.logger.error(`Could not schedule daily alerts: ${error.message}`),
    );
  }

  schedule() {
    return this.queue.upsertJobScheduler(
      DAILY_ALERTS_SCHEDULER,
      { pattern: DAILY_ALERTS_PATTERN, tz: DAILY_ALERTS_TZ },
      { name: NotificationJob.EVALUATE_ALL, opts: DEFAULT_JOB_OPTIONS },
    );
  }
}
