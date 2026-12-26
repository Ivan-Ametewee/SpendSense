import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';

export type CheckStatus = 'up' | 'down' | 'not_configured';

export interface ReadinessResult {
  status: 'ok' | 'error';
  checks: { database: CheckStatus; redis: CheckStatus };
}

const CHECK_TIMEOUT_MS = 3000;

@Injectable()
export class HealthService implements OnModuleDestroy {
  private readonly logger = new Logger(HealthService.name);
  private readonly redis?: Redis;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    const redisUrl = config.get<string>('REDIS_URL');
    if (redisUrl) {
      this.redis = new Redis(redisUrl, {
        lazyConnect: true,
        connectTimeout: CHECK_TIMEOUT_MS,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
      });
      // Errors surface through ping(); avoid unhandled 'error' events.
      this.redis.on('error', () => undefined);
    }
  }

  async readiness(): Promise<ReadinessResult> {
    const [database, redis] = await Promise.all([
      this.check('database', () => this.prisma.$queryRaw`SELECT 1`),
      this.redis
        ? this.check('redis', () => this.pingRedis())
        : Promise.resolve<CheckStatus>('not_configured'),
    ]);
    const healthy = database === 'up' && redis !== 'down';
    return { status: healthy ? 'ok' : 'error', checks: { database, redis } };
  }

  async onModuleDestroy(): Promise<void> {
    this.redis?.disconnect();
  }

  private async pingRedis(): Promise<void> {
    if (this.redis!.status === 'wait' || this.redis!.status === 'end') {
      await this.redis!.connect();
    }
    await this.redis!.ping();
  }

  private async check(
    name: string,
    probe: () => Promise<unknown>,
  ): Promise<CheckStatus> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error('timed out')),
        CHECK_TIMEOUT_MS,
      );
    });
    try {
      await Promise.race([probe(), timeout]);
      return 'up';
    } catch (error) {
      // Log only the message; never return connection details to clients.
      this.logger.warn(
        `${name} readiness check failed: ${(error as Error).message}`,
      );
      return 'down';
    } finally {
      clearTimeout(timer);
    }
  }
}
