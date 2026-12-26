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
import type { UpdateCategoryDto } from './dto/update-category.dto.js';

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

  /**
   * Edits a category. Transactions reference it by id, so recorded history
   * is unchanged; a rename simply relabels it everywhere.
   */
  async update(
    userId: string,
    categoryId: string,
    input: UpdateCategoryDto,
  ): Promise<CategoryView> {
    const current = await this.owned(userId, categoryId);
    if (input.name !== undefined) {
      await this.assertNameFree(
        userId,
        input.name,
        current.type as 'INCOME' | 'EXPENSE',
        categoryId,
      );
    }
    try {
      return toCategoryView(
        await this.prisma.transactionCategory.update({
          where: { id: current.id },
          data: {
            name: input.name,
            icon: input.icon,
            color: input.color,
            description: input.description,
            isActive: input.isActive,
          },
        }),
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw duplicate(input.name ?? current.name, false);
      }
      throw error;
    }
  }

  /**
   * Retires a category (spec §7.4). Defaults and categories used by any
   * transaction are archived, so history keeps them; an unused custom
   * category is deleted outright.
   */
  async archive(
    userId: string,
    categoryId: string,
  ): Promise<{ id: string; outcome: 'ARCHIVED' | 'DELETED' }> {
    const category = await this.owned(userId, categoryId);
    const used = await this.prisma.transaction.count({
      where: { userId, categoryId },
      take: 1,
    });
    if (!category.isDefault && used === 0) {
      try {
        await this.prisma.transactionCategory.delete({
          where: { id: categoryId },
        });
        return { id: categoryId, outcome: 'DELETED' };
      } catch (error) {
        // Referenced from elsewhere (or newly used): archive instead.
        if (
          !(error instanceof Prisma.PrismaClientKnownRequestError) ||
          error.code !== 'P2003'
        ) {
          throw error;
        }
      }
    }
    await this.prisma.transactionCategory.update({
      where: { id: categoryId },
      data: { isActive: false },
    });
    return { id: categoryId, outcome: 'ARCHIVED' };
  }

  private async owned(userId: string, categoryId: string) {
    const category = await this.prisma.transactionCategory.findFirst({
      where: { id: categoryId, userId },
    });
    if (!category) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        'We could not find that record.',
        HttpStatus.NOT_FOUND,
      );
    }
    return category;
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
