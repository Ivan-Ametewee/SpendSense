import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { DbClient } from '../../infrastructure/database/db-client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { toCategoryView, type CategoryView } from './category.view.js';
import { DEFAULT_CATEGORIES } from './domain/default-categories.js';
import type { CreateCategoryDto } from './dto/create-category.dto.js';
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

  /** A user-created category. Names are unique per type, ignoring case. */
  async create(
    userId: string,
    input: CreateCategoryDto,
  ): Promise<CategoryView> {
    await this.assertNameFree(userId, input.name, input.type);
    try {
      return toCategoryView(
        await this.prisma.transactionCategory.create({
          data: {
            userId,
            name: input.name,
            type: input.type,
            icon: input.icon ?? null,
            color: input.color ?? null,
            description: input.description ?? null,
          },
        }),
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw duplicate(input.name, false);
      }
      throw error;
    }
  }

  /** 409 if the user already has a category of this type with this name. */
  private async assertNameFree(
    userId: string,
    name: string,
    type: 'INCOME' | 'EXPENSE',
    exceptId?: string,
  ) {
    const clash = await this.prisma.transactionCategory.findFirst({
      where: {
        userId,
        type,
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { isActive: true },
    });
    if (clash) throw duplicate(name, !clash.isActive);
  }
}

function duplicate(name: string, archived: boolean) {
  return new AppException(
    ErrorCode.DUPLICATE_OPERATION,
    archived
      ? `You have an archived category called "${name}". Restore it instead.`
      : `You already have a category called "${name}".`,
    HttpStatus.CONFLICT,
    [{ field: 'name', message: 'Choose a different name.' }],
  );
}
