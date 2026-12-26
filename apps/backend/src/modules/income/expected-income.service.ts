import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import { assertSupportedCurrency } from '../../common/money/currencies.js';
import { parseDateOnly } from '../../common/validation/date-only.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { CreateExpectedIncomeDto } from './dto/create-expected-income.dto.js';
import {
  toExpectedIncomeView,
  type ExpectedIncomeView,
} from './expected-income.view.js';

/**
 * Anticipated income. Never touches the ledger: balances change only when
 * receipt is confirmed and an actual income transaction is recorded.
 */
@Injectable()
export class ExpectedIncomeService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    userId: string,
    input: CreateExpectedIncomeDto,
  ): Promise<ExpectedIncomeView> {
    assertSupportedCurrency(input.currency);
    if (input.incomeSourceId) {
      await this.assertSource(userId, input.incomeSourceId, input.currency);
    }
    try {
      return toExpectedIncomeView(
        await this.prisma.expectedIncome.create({
          data: {
            userId,
            incomeSourceId: input.incomeSourceId ?? null,
            amount: BigInt(input.amount),
            currency: input.currency,
            expectedDate: parseDateOnly(input.expectedDate),
            confidence: input.confidence,
            notes: input.notes ?? null,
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

  /** The source must be the user's, active, and in the same currency. */
  private async assertSource(
    userId: string,
    incomeSourceId: string,
    currency: string,
  ) {
    const source = await this.prisma.incomeSource.findFirst({
      where: { id: incomeSourceId, userId },
      select: { isActive: true, currency: true, name: true },
    });
    if (!source) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        'We could not find that income source.',
        HttpStatus.NOT_FOUND,
        [{ field: 'incomeSourceId', message: 'Unknown income source.' }],
      );
    }
    if (!source.isActive) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        `${source.name} is archived.`,
        HttpStatus.UNPROCESSABLE_ENTITY,
        [
          {
            field: 'incomeSourceId',
            message: 'Choose an active income source.',
          },
        ],
      );
    }
    if (source.currency !== currency) {
      throw new AppException(
        ErrorCode.ACCOUNT_CURRENCY_MISMATCH,
        `${source.name} is paid in ${source.currency}, not ${currency}.`,
        HttpStatus.UNPROCESSABLE_ENTITY,
        [{ field: 'currency', message: `Use ${source.currency}.` }],
      );
    }
  }
}
