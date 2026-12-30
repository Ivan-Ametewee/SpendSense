import { Module } from '@nestjs/common';
import { QueueModule } from '../infrastructure/queue/queue.module.js';
import { NotificationsModule } from '../modules/notifications/notifications.module.js';
import { NotificationProcessor } from './notifications/notification.processor.js';
import { NotificationScheduler } from './notifications/notification.scheduler.js';

/** Background workers and schedules (Phase 9.2); loaded only when enabled. */
@Module({
  imports: [QueueModule, NotificationsModule],
  providers: [NotificationProcessor, NotificationScheduler],
})
export class JobsModule {}
