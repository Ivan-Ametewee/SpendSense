import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import { assertSupportedCurrency } from '../../common/money/currencies.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { CreateIncomeSourceDto } from './dto/create-income-source.dto.js';
import type { ListIncomeSourcesQuery } from './dto/list-income-sources.query.js';
import {
  toIncomeSourceView,
  type IncomeSourceView,
} from './income-source.view.js';

@Injectable()
export class IncomeSourcesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    userId: string,
    input: CreateIncomeSourceDto,
  ): Promise<IncomeSourceView> {
    assertSupportedCurrency(input.currency);
    try {
      return toIncomeSourceView(
        await this.prisma.incomeSource.create({
          data: {
            userId,
            name: input.name,
            frequency: input.frequency,
            expectedAmount:
              input.expectedAmount === undefined
                ? null
                : BigInt(input.expectedAmount),
            currency: input.currency,
          },
        }),
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new AppException(
          ErrorCode.RESOURCE_NOT_FOUND,
          'Your profile has not been set up yet.',
          HttpStatus.NOT_FOUND,
        );
      }
      throw error;
    }
  }

  /** The user's income sources, oldest first (spec §9.2). */
  async list(
    userId: string,
    query: ListIncomeSourcesQuery,
  ): Promise<IncomeSourceView[]> {
    const sources = await this.prisma.incomeSource.findMany({
      where: { userId, ...(query.includeArchived ? {} : { isActive: true }) },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return sources.map(toIncomeSourceView);
  }

  /** One of the user's income sources (spec §9.3). */
  async get(userId: string, incomeSourceId: string): Promise<IncomeSourceView> {
    const source = await this.prisma.incomeSource.findFirst({
      where: { id: incomeSourceId, userId },
    });
    if (!source) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        'We could not find that record.',
        HttpStatus.NOT_FOUND,
      );
    }
    return toIncomeSourceView(source);
  }
}
