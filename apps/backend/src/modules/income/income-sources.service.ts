import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import { assertSupportedCurrency } from '../../common/money/currencies.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { CreateIncomeSourceDto } from './dto/create-income-source.dto.js';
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
}
