import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import { assertSupportedCurrency } from '../../common/money/currencies.js';
import { parseDateOnly } from '../../common/validation/date-only.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { toCommitmentView, type CommitmentView } from './commitment.view.js';
import type { CreateCommitmentDto } from './dto/create-commitment.dto.js';

/**
 * Bills and other obligations. A commitment is a plan, not money: balances
 * change only when an occurrence is paid through a posted transaction.
 */
@Injectable()
export class CommitmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    userId: string,
    input: CreateCommitmentDto,
  ): Promise<CommitmentView> {
    assertSupportedCurrency(input.currency);
    try {
      return toCommitmentView(
        await this.prisma.financialCommitment.create({
          data: {
            userId,
            name: input.name,
            description: input.description ?? null,
            amount: BigInt(input.amount),
            currency: input.currency,
            frequency: input.frequency,
            priority: input.priority,
            isMandatory: input.isMandatory,
            nextDueDate: parseDateOnly(input.nextDueDate),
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
