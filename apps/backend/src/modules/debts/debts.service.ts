import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import { assertSupportedCurrency } from '../../common/money/currencies.js';
import { parseDateOnly } from '../../common/validation/date-only.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { TransactionsService } from '../transactions/transactions.service.js';
import { openingPostings } from './domain/debt-postings.js';
import { toDebtView, type DebtView } from './debt.view.js';
import type { CreateDebtDto } from './dto/create-debt.dto.js';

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
}
