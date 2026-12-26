import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import { assertSupportedCurrency } from '../../common/money/currencies.js';
import { parseDateOnly } from '../../common/validation/date-only.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { CreateSavingsGoalDto } from './dto/create-savings-goal.dto.js';
import type { ListSavingsGoalsQuery } from './dto/list-savings-goals.query.js';
import type { UpdateSavingsGoalDto } from './dto/update-savings-goal.dto.js';
import {
  toSavingsGoalView,
  type SavingsGoalView,
} from './savings-goal.view.js';

/**
 * Savings goals are planning objects, not accounts: money moves between the
 * user's accounts as transfers, and goal progress is derived (3.4.5).
 */
@Injectable()
export class SavingsGoalsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    userId: string,
    input: CreateSavingsGoalDto,
  ): Promise<SavingsGoalView> {
    assertSupportedCurrency(input.currency);
    try {
      return toSavingsGoalView(
        await this.prisma.savingsGoal.create({
          data: {
            userId,
            name: input.name,
            targetAmount: BigInt(input.targetAmount),
            currency: input.currency,
            targetDate: input.targetDate
              ? parseDateOnly(input.targetDate)
              : null,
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
   * The user's goals: nearest deadline first, goals without one last, then
   * by name. Archived goals only when asked for.
   */
  async list(
    userId: string,
    query: ListSavingsGoalsQuery,
  ): Promise<SavingsGoalView[]> {
    const goals = await this.prisma.savingsGoal.findMany({
      where: {
        userId,
        ...(query.includeArchived ? {} : { status: 'ACTIVE' }),
      },
      orderBy: [
        { targetDate: { sort: 'asc', nulls: 'last' } },
        { name: 'asc' },
        { id: 'asc' },
      ],
    });
    return goals.map(toSavingsGoalView);
  }

  async get(userId: string, goalId: string): Promise<SavingsGoalView> {
    return toSavingsGoalView(await this.owned(userId, goalId));
  }

  /** Edits an active goal; archived goals are closed (409). */
  async update(
    userId: string,
    goalId: string,
    input: UpdateSavingsGoalDto,
  ): Promise<SavingsGoalView> {
    const current = await this.owned(userId, goalId);
    const { count } = await this.prisma.savingsGoal.updateMany({
      where: { id: current.id, userId, status: 'ACTIVE' },
      data: {
        name: input.name,
        targetAmount:
          input.targetAmount === undefined
            ? undefined
            : BigInt(input.targetAmount),
        targetDate:
          input.targetDate === undefined
            ? undefined
            : input.targetDate === null
              ? null
              : parseDateOnly(input.targetDate),
      },
    });
    if (count !== 1) throw archived();
    return this.get(userId, current.id);
  }

  /**
   * Archives a goal: hidden from the default list and no longer editable.
   * The goal and its contribution history are kept; repeating is harmless.
   */
  async archive(userId: string, goalId: string): Promise<SavingsGoalView> {
    const current = await this.owned(userId, goalId);
    if (current.status !== 'ARCHIVED') {
      await this.prisma.savingsGoal.updateMany({
        where: { id: current.id, userId },
        data: { status: 'ARCHIVED' },
      });
    }
    return this.get(userId, current.id);
  }

  protected async owned(userId: string, goalId: string) {
    const goal = await this.prisma.savingsGoal.findFirst({
      where: { id: goalId, userId },
    });
    if (!goal) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        'We could not find that savings goal.',
        HttpStatus.NOT_FOUND,
      );
    }
    return goal;
  }
}

export function archived() {
  return new AppException(
    ErrorCode.INVALID_FINANCIAL_STATE,
    'This savings goal is archived.',
    HttpStatus.CONFLICT,
  );
}
