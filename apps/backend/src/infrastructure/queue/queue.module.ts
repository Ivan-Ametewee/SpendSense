import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { redisOptionsFromUrl } from '../redis/redis.config.js';
import {
  DEFAULT_JOB_OPTIONS,
  NOTIFICATIONS_QUEUE,
  queuePrefix,
} from './queue.constants.js';

/** BullMQ on the configured Redis, with the app's queues (Task 9.2.2). */
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: redisOptionsFromUrl(config.getOrThrow<string>('REDIS_URL')),
        prefix: queuePrefix({ NODE_ENV: config.get<string>('NODE_ENV') }),
        defaultJobOptions: DEFAULT_JOB_OPTIONS,
      }),
    }),
    BullModule.registerQueue({ name: NOTIFICATIONS_QUEUE }),
  ],
  exports: [BullModule],
})
export class QueueModule {}
