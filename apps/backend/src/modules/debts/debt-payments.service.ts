import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import type { DbClient } from '../../infrastructure/database/db-client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { IdempotencyService } from '../../infrastructure/idempotency/idempotency.service.js';
import { TransactionsService } from '../transactions/transactions.service.js';
import { debtBalances, OPEN_STATUSES } from './debt-balances.js';
import { closed } from './debts.service.js';
import { debtStatus } from './domain/debt-outstanding.js';
import { paymentPostings } from './domain/debt-postings.js';
import type { RecordDebtPaymentDto } from './dto/record-debt-payment.dto.js';

export interface DebtPaymentView {
  paymentId: string;
  debtId: string;
  transactionId: string;
  amount: string;
  principalAmount: string;
  interestAmount: string;
  feeAmount: string;
  currency: string;
  paymentDate: Date;
  /** The debt after this payment. */
  outstandingAmount: string;
  status: string;
}

/** Records repayments of debts (spec §14.5). */
@Injectable()
export class DebtPaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /**
   * Posts the repayment (principal settles the debt; interest and fees are
   * expense or income) and records it, atomically. The principal can never
   * exceed what is outstanding. Send an Idempotency-Key so a retry is not
   * recorded twice.
   */
  record(
    userId: string,
    debtId: string,
    input: RecordDebtPaymentDto,
    idempotencyKey?: string,
  ): Promise<DebtPaymentView> {
    const write = (tx: DbClient) =>
      this.recordWithin(tx, userId, debtId, input);
    return idempotencyKey === undefined
      ? this.prisma.$transaction(write)
      : this.idempotency.run(
          userId,
          idempotencyKey,
          'debts.pay',
          [debtId, input],
          write,
        );
  }

  private async recordWithin(
    tx: DbClient,
    userId: string,
    debtId: string,
    input: RecordDebtPaymentDto,
  ): Promise<DebtPaymentView> {
    // Lock the debt: concurrent payments are checked one after another.
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM debts
      WHERE id = ${debtId}::uuid AND user_id = ${userId}::uuid
      FOR UPDATE`;
    if (locked.length === 0) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        'We could not find that debt.',
        HttpStatus.NOT_FOUND,
      );
    }
    const debt = await tx.debt.findUniqueOrThrow({ where: { id: debtId } });
    const current = (await debtBalances(tx, [debt])).get(debt.id)!;
    if (!OPEN_STATUSES.includes(current.status)) throw closed();
    if (input.currency !== debt.currency) {
      throw new AppException(
        ErrorCode.ACCOUNT_CURRENCY_MISMATCH,
        `This debt is in ${debt.currency}.`,
        HttpStatus.UNPROCESSABLE_ENTITY,
        [{ field: 'currency', message: `Use ${debt.currency}.` }],
      );
    }
    const amount = BigInt(input.amount);
    const interest = BigInt(input.interestAmount ?? '0');
    const fees = BigInt(input.feeAmount ?? '0');
    const principal = amount - interest - fees;
    if (principal < 0n) {
      throw validation(
        'interestAmount',
        'Interest and fees cannot be more than the payment.',
      );
    }
    if (principal > current.outstanding) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        `Only ${current.outstanding} is outstanding; the principal part of this payment is ${principal}.`,
        HttpStatus.UNPROCESSABLE_ENTITY,
        [
          {
            field: 'amount',
            message: 'The principal cannot exceed what is outstanding.',
          },
        ],
      );
    }
    const paymentDate = input.paymentDate
      ? new Date(input.paymentDate)
      : new Date();
    const transaction = await this.transactions.recordAdjustmentWithin(
      tx,
      userId,
      {
        accountId: input.accountId,
        amount,
        currency: debt.currency,
        description:
          debt.type === 'MONEY_OWED'
            ? `Debt repayment: ${debt.name}`
            : `Repayment received: ${debt.name}`,
        transactionDate: paymentDate,
      },
      paymentPostings(
        debt.type,
        { principal, charges: interest + fees },
        debt.openingTransactionId !== null,
      ),
    );
    const payment = await tx.debtPayment.create({
      data: {
        debtId: debt.id,
        amount,
        interestAmount: interest,
        feeAmount: fees,
        currency: debt.currency,
        transactionId: transaction.id,
        paymentDate,
      },
    });
    // Refresh the cached columns to match the derived values.
    const outstanding = current.outstanding - principal;
    const status = debtStatus(debt.status, debt.principalAmount, outstanding);
    await tx.debt.update({
      where: { id: debt.id },
      data: { outstandingAmount: outstanding, status },
    });
    return {
      paymentId: payment.id,
      debtId: debt.id,
      transactionId: transaction.id,
      amount: amount.toString(),
      principalAmount: principal.toString(),
      interestAmount: interest.toString(),
      feeAmount: fees.toString(),
      currency: debt.currency,
      paymentDate,
      outstandingAmount: outstanding.toString(),
      status,
    };
  }
}

function validation(field: string, message: string) {
  return new AppException(
    ErrorCode.VALIDATION_ERROR,
    message,
    HttpStatus.UNPROCESSABLE_ENTITY,
    [{ field, message }],
  );
}
