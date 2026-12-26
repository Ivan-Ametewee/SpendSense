import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import { assertSupportedCurrency } from '../../common/money/currencies.js';
import { parseDateOnly } from '../../common/validation/date-only.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { FinancialEventStatus } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { CreateExpectedIncomeDto } from './dto/create-expected-income.dto.js';
import type { UpdateExpectedIncomeDto } from './dto/update-expected-income.dto.js';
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

  /**
   * Edits expected income that is still open. RECEIVED and CANCELLED records
   * are closed (409 INVALID_FINANCIAL_STATE).
   */
  async update(
    userId: string,
    expectedIncomeId: string,
    input: UpdateExpectedIncomeDto,
  ): Promise<ExpectedIncomeView> {
    const current = await this.owned(userId, expectedIncomeId);
    if (input.incomeSourceId) {
      await this.assertSource(userId, input.incomeSourceId, current.currency);
    }
    const { count } = await this.prisma.expectedIncome.updateMany({
      where: { id: current.id, userId, status: { in: OPEN_STATUSES } },
      data: {
        incomeSourceId: input.incomeSourceId,
        amount: input.amount === undefined ? undefined : BigInt(input.amount),
        expectedDate:
          input.expectedDate === undefined
            ? undefined
            : parseDateOnly(input.expectedDate),
        confidence: input.confidence,
        status: input.status,
        notes: input.notes,
      },
    });
    if (count !== 1) throw closed();
    return toExpectedIncomeView(
      await this.prisma.expectedIncome.findUniqueOrThrow({
        where: { id: current.id },
      }),
    );
  }

  /**
   * Cancels open expected income: it stays on record as CANCELLED and stops
   * counting towards forecasts. Repeating the call is harmless.
   */
  async cancel(
    userId: string,
    expectedIncomeId: string,
  ): Promise<ExpectedIncomeView> {
    const current = await this.owned(userId, expectedIncomeId);
    if (current.status !== 'CANCELLED') {
      const { count } = await this.prisma.expectedIncome.updateMany({
        where: { id: current.id, userId, status: { in: OPEN_STATUSES } },
        data: { status: 'CANCELLED' },
      });
      if (count !== 1) {
        const now = await this.owned(userId, expectedIncomeId);
        if (now.status !== 'CANCELLED') throw closed();
      }
    }
    return toExpectedIncomeView(
      await this.prisma.expectedIncome.findUniqueOrThrow({
        where: { id: current.id },
      }),
    );
  }

  private async owned(userId: string, expectedIncomeId: string) {
    const record = await this.prisma.expectedIncome.findFirst({
      where: { id: expectedIncomeId, userId },
    });
    if (!record) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        'We could not find that record.',
        HttpStatus.NOT_FOUND,
      );
    }
    return record;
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

/** Expected income that can still change, be received or be cancelled. */
export const OPEN_STATUSES = [
  'EXPECTED',
  'CONFIRMED',
  'DELAYED',
  'OVERDUE',
] as const satisfies FinancialEventStatus[];

function closed() {
  return new AppException(
    ErrorCode.INVALID_FINANCIAL_STATE,
    'This expected income has already been received or cancelled.',
    HttpStatus.CONFLICT,
  );
}
