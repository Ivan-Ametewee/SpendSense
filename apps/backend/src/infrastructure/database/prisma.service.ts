import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client.js';

/**
 * Interactive transaction limits. Prisma's defaults (wait 2 s for a pooled
 * connection, run for 5 s) turned bursts of concurrent financial writes into
 * 500s against the remote database; postings take several round trips.
 */
export const TRANSACTION_OPTIONS = { maxWait: 10_000, timeout: 20_000 };

/**
 * Application-wide Prisma client. Connects when the module initialises and
 * disconnects on shutdown so connections follow the Nest lifecycle.
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(config: ConfigService) {
    super({
      adapter: new PrismaPg({
        connectionString: config.getOrThrow<string>('DATABASE_URL'),
      }),
      transactionOptions: TRANSACTION_OPTIONS,
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
