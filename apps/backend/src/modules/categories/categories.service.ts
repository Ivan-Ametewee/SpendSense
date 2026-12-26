import { Injectable } from '@nestjs/common';
import type { DbClient } from '../../infrastructure/database/db-client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { toCategoryView, type CategoryView } from './category.view.js';
import { DEFAULT_CATEGORIES } from './domain/default-categories.js';
import type { ListCategoriesQuery } from './dto/list-categories.query.js';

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
      data: DEFAULT_CATEGORIES.map((c) => ({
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

  /** The user's categories: income first, then by name. */
  async list(
    userId: string,
    query: ListCategoriesQuery,
  ): Promise<CategoryView[]> {
    const categories = await this.prisma.transactionCategory.findMany({
      where: {
        userId,
        type: query.type ?? { in: ['INCOME', 'EXPENSE'] },
        ...(query.includeArchived ? {} : { isActive: true }),
      },
      orderBy: [{ type: 'asc' }, { name: 'asc' }, { id: 'asc' }],
    });
    return categories.map(toCategoryView);
  }
}
