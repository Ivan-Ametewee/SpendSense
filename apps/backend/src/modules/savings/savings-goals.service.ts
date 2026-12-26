import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import { assertSupportedCurrency } from '../../common/money/currencies.js';
import { parseDateOnly } from '../../common/validation/date-only.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { CreateSavingsGoalDto } from './dto/create-savings-goal.dto.js';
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
}
