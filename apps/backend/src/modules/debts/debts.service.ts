import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import { assertSupportedCurrency } from '../../common/money/currencies.js';
import { parseDateOnly } from '../../common/validation/date-only.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { DebtStatus } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { TransactionsService } from '../transactions/transactions.service.js';
import { openingPostings } from './domain/debt-postings.js';
import { toDebtView, type DebtView } from './debt.view.js';
import type { CreateDebtDto } from './dto/create-debt.dto.js';
import type { ListDebtsQuery } from './dto/list-debts.query.js';
import type { UpdateDebtDto } from './dto/update-debt.dto.js';

/**
 * Debts: money the user owes (MONEY_OWED) or is owed (MONEY_LENT). Cash
 * moves only through posted transactions; borrowed money is a liability
 * and lent money an asset, never income or expense.
 */
@Injectable()
export class DebtsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionsService,
  ) {}

  /**
   * Records a debt. With `accountId`, the money moved now and is posted
   * (loan received into, or money lent from, that account); without it, the
   * debt predates the books and nothing is posted.
   */
  async create(userId: string, input: CreateDebtDto): Promise<DebtView> {
    assertSupportedCurrency(input.currency);
    const principal = BigInt(input.principalAmount);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const opening = input.accountId
          ? await this.transactions.recordAdjustmentWithin(
              tx,
              userId,
              {
                accountId: input.accountId,
                amount: principal,
                currency: input.currency,
                description:
                  input.type === 'MONEY_OWED'
                    ? `Loan received: ${input.name}`
                    : `Money lent: ${input.name}`,
                transactionDate: new Date(),
              },
              openingPostings(input.type, principal),
            )
          : null;
        return toDebtView(
          await tx.debt.create({
            data: {
              userId,
              name: input.name,
              type: input.type,
              principalAmount: principal,
              outstandingAmount: principal,
              currency: input.currency,
              dueDate: input.dueDate ? parseDateOnly(input.dueDate) : null,
              interestRate: input.interestRate ?? null,
              openingTransactionId: opening?.id ?? null,
            },
          }),
        );
      });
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

  /** The user's debts: nearest due date first (none last), then name. */
  async list(userId: string, query: ListDebtsQuery): Promise<DebtView[]> {
    const debts = await this.prisma.debt.findMany({
      where: { userId, type: query.type, status: query.status },
      orderBy: [
        { dueDate: { sort: 'asc', nulls: 'last' } },
        { name: 'asc' },
        { id: 'asc' },
      ],
    });
    return debts.map(toDebtView);
  }

  async get(userId: string, debtId: string): Promise<DebtView> {
    return toDebtView(await this.owned(userId, debtId));
  }

  /** Edits an open debt's details; settled or cancelled debts are closed. */
  async update(
    userId: string,
    debtId: string,
    input: UpdateDebtDto,
  ): Promise<DebtView> {
    const current = await this.owned(userId, debtId);
    const { count } = await this.prisma.debt.updateMany({
      where: { id: current.id, userId, status: { in: OPEN_STATUSES } },
      data: {
        name: input.name,
        dueDate:
          input.dueDate === undefined
            ? undefined
            : input.dueDate === null
              ? null
              : parseDateOnly(input.dueDate),
        interestRate: input.interestRate,
      },
    });
    if (count !== 1) throw closed();
    return this.get(userId, current.id);
  }

  protected async owned(userId: string, debtId: string) {
    const debt = await this.prisma.debt.findFirst({
      where: { id: debtId, userId },
    });
    if (!debt) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        'We could not find that debt.',
        HttpStatus.NOT_FOUND,
      );
    }
    return debt;
  }
}

/** Debts with money still to settle. */
export const OPEN_STATUSES = [
  'ACTIVE',
  'PARTIALLY_PAID',
] as const satisfies DebtStatus[];

export function closed() {
  return new AppException(
    ErrorCode.INVALID_FINANCIAL_STATE,
    'This debt has been settled or cancelled.',
    HttpStatus.CONFLICT,
  );
}
