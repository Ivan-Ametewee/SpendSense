import { Injectable } from '@nestjs/common';
import type { DbClient } from '../../infrastructure/database/db-client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { DEFAULT_INCOME_CATEGORIES } from './domain/default-categories.js';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Gives the user the default categories. Safe to retry: existing
   * (name, type) pairs are skipped. Pass `db` to join the caller's transaction.
   */
  async initializeDefaults(
    userId: string,
    db: DbClient = this.prisma,
  ): Promise<void> {
    await db.transactionCategory.createMany({
      data: DEFAULT_INCOME_CATEGORIES.map((c) => ({
        userId,
        name: c.name,
        type: c.type,
        icon: c.icon,
        description: c.description ?? null,
        isDefault: true,
      })),
      skipDuplicates: true,
    });
  }
}
