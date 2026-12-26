import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import type { DbClient } from '../../infrastructure/database/db-client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { IdempotencyService } from '../../infrastructure/idempotency/idempotency.service.js';
import { TransactionsService } from '../transactions/transactions.service.js';
import type { RecordContributionDto } from './dto/record-contribution.dto.js';
import { archived } from './savings-goals.service.js';

export interface ContributionView {
  contributionId: string;
  savingsGoalId: string;
  /** The transfer that moved the money. */
  transactionId: string;
  amount: string;
  currency: string;
  contributedAt: Date;
  status: 'RECORDED';
}

/** Records money moved towards a savings goal (spec §13.5). */
@Injectable()
export class ContributionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /**
   * Records the transfer (and its journal entry) and the contribution linked
   * to it, atomically. Send an Idempotency-Key so a retry is not recorded
   * twice: each call without one is a new contribution.
   */
  record(
    userId: string,
    goalId: string,
    input: RecordContributionDto,
    idempotencyKey?: string,
  ): Promise<ContributionView> {
    const write = (tx: DbClient) =>
      this.recordWithin(tx, userId, goalId, input);
    return idempotencyKey === undefined
      ? this.prisma.$transaction(write)
      : this.idempotency.run(
          userId,
          idempotencyKey,
          'savings-goals.contribute',
          [goalId, input],
          write,
        );
  }

  private async recordWithin(
    tx: DbClient,
    userId: string,
    goalId: string,
    input: RecordContributionDto,
  ): Promise<ContributionView> {
    const goal = await tx.savingsGoal.findFirst({
      where: { id: goalId, userId },
    });
    if (!goal) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        'We could not find that savings goal.',
        HttpStatus.NOT_FOUND,
      );
    }
    if (goal.status !== 'ACTIVE') throw archived();
    if (input.currency !== goal.currency) {
      throw new AppException(
        ErrorCode.ACCOUNT_CURRENCY_MISMATCH,
        `This goal is saved in ${goal.currency}.`,
        HttpStatus.UNPROCESSABLE_ENTITY,
        [{ field: 'currency', message: `Use ${goal.currency}.` }],
      );
    }
    const contributedAt = input.contributedAt
      ? new Date(input.contributedAt)
      : new Date();
    const transfer = await this.transactions.createTransferWithin(tx, userId, {
      sourceAccountId: input.sourceAccountId,
      destinationAccountId: input.destinationAccountId,
      amount: input.amount,
      currency: input.currency,
      description: `Savings: ${goal.name}`,
      transactionDate: contributedAt.toISOString(),
    });
    const contribution = await tx.savingsContribution.create({
      data: {
        savingsGoalId: goal.id,
        amount: BigInt(input.amount),
        currency: input.currency,
        transactionId: transfer.transactionId,
        contributedAt,
      },
    });
    return {
      contributionId: contribution.id,
      savingsGoalId: goal.id,
      transactionId: transfer.transactionId,
      amount: contribution.amount.toString(),
      currency: contribution.currency,
      contributedAt: contribution.contributedAt,
      status: 'RECORDED',
    };
  }
}
