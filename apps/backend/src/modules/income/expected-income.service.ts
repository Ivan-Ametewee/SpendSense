import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import {
  decodeCursor,
  DEFAULT_PAGE_SIZE,
  toPage,
} from '../../common/http/pagination.js';
import { assertSupportedCurrency } from '../../common/money/currencies.js';
import { parseDateOnly } from '../../common/validation/date-only.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { FinancialEventStatus } from '../../generated/prisma/enums.js';
import type { DbClient } from '../../infrastructure/database/db-client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { IdempotencyService } from '../../infrastructure/idempotency/idempotency.service.js';
import { TransactionsService } from '../transactions/transactions.service.js';
import type { CreateExpectedIncomeDto } from './dto/create-expected-income.dto.js';
import type { ListExpectedIncomeQuery } from './dto/list-expected-income.query.js';
import type { ReceiveExpectedIncomeDto } from './dto/receive-expected-income.dto.js';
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
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /**
   * Confirms receipt (spec §10.4): records the actual income transaction and
   * its journal entry, marks the expected income RECEIVED and links the two,
   * atomically. Both the expected and received amounts are kept.
   *
   * Idempotent: confirming again returns the original receipt. Concurrent
   * confirmations are serialised by a row lock, so money is recorded once.
   */
  receive(
    userId: string,
    expectedIncomeId: string,
    input: ReceiveExpectedIncomeDto,
    idempotencyKey?: string,
  ): Promise<ReceiptView> {
    const write = (tx: DbClient) =>
      this.receiveWithin(tx, userId, expectedIncomeId, input);
    return idempotencyKey === undefined
      ? this.prisma.$transaction(write)
      : this.idempotency.run(
          userId,
          idempotencyKey,
          'expected-income.receive',
          [expectedIncomeId, input],
          write,
        );
  }

  private async receiveWithin(
    tx: DbClient,
    userId: string,
    expectedIncomeId: string,
    input: ReceiveExpectedIncomeDto,
  ): Promise<ReceiptView> {
    // Lock the row: a concurrent confirmation waits, then sees RECEIVED.
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM expected_income
      WHERE id = ${expectedIncomeId}::uuid AND user_id = ${userId}::uuid
      FOR UPDATE`;
    if (locked.length === 0) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        'We could not find that record.',
        HttpStatus.NOT_FOUND,
      );
    }
    const expected = await tx.expectedIncome.findUniqueOrThrow({
      where: { id: expectedIncomeId },
      include: { incomeSource: { select: { name: true } } },
    });
    if (expected.status === 'RECEIVED') return toReceiptView(expected);
    if (!(OPEN_STATUSES as readonly string[]).includes(expected.status)) {
      throw closed();
    }

    const receivedAmount = input.receivedAmount ?? expected.amount.toString();
    const receivedAt = input.receivedDate
      ? new Date(input.receivedDate)
      : new Date();
    const transaction = await this.transactions.createWithin(tx, userId, {
      accountId: input.accountId,
      categoryId: input.categoryId,
      type: 'INCOME',
      amount: receivedAmount,
      currency: expected.currency,
      description:
        input.description ?? expected.incomeSource?.name ?? 'Expected income',
      transactionDate: receivedAt.toISOString(),
    });
    const updated = await tx.expectedIncome.update({
      where: { id: expected.id },
      data: {
        status: 'RECEIVED',
        receivedAt,
        receivedAmount: BigInt(receivedAmount),
        receivedTransactionId: transaction.id,
      },
    });
    return toReceiptView(updated);
  }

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
   * The user's expected income, soonest first (expectedDate, then id),
   * filtered and cursor-paginated.
   */
  async list(userId: string, query: ListExpectedIncomeQuery) {
    const start = query.startDate ? parseDateOnly(query.startDate) : undefined;
    const end = query.endDate ? parseDateOnly(query.endDate) : undefined;
    if (start && end && start > end) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Choose a valid date range: the start must not be after the end.',
        HttpStatus.BAD_REQUEST,
        [{ field: 'startDate', message: 'Invalid date range.' }],
      );
    }
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;
    const after = query.cursor ? decodeCursor(query.cursor) : null;
    const rows = await this.prisma.expectedIncome.findMany({
      where: {
        userId,
        status: query.status,
        ...(query.open && { AND: [{ status: { in: OPEN_STATUSES } }] }),
        incomeSourceId: query.incomeSourceId,
        expectedDate: start || end ? { gte: start, lte: end } : undefined,
        ...(after && {
          OR: [
            { expectedDate: { gt: after.at } },
            { expectedDate: after.at, id: { gt: after.id } },
          ],
        }),
      },
      orderBy: [{ expectedDate: 'asc' }, { id: 'asc' }],
      take: limit + 1,
    });
    const page = toPage(rows, limit, (e) => ({ at: e.expectedDate, id: e.id }));
    return { ...page, data: page.data.map(toExpectedIncomeView) };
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

export interface ReceiptView {
  expectedIncomeId: string;
  transactionId: string;
  status: 'RECEIVED';
  expectedAmount: string;
  receivedAmount: string;
  currency: string;
  receivedAt: Date;
}

function toReceiptView(
  e: Prisma.ExpectedIncomeGetPayload<object>,
): ReceiptView {
  return {
    expectedIncomeId: e.id,
    transactionId: e.receivedTransactionId!,
    status: 'RECEIVED',
    expectedAmount: e.amount.toString(),
    receivedAmount: e.receivedAmount!.toString(),
    currency: e.currency,
    receivedAt: e.receivedAt!,
  };
}
