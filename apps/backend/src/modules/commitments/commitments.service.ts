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
import type { CommitmentStatus } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { toCommitmentView, type CommitmentView } from './commitment.view.js';
import type { CreateCommitmentDto } from './dto/create-commitment.dto.js';
import { OccurrenceGeneratorService } from './occurrence-generator.service.js';
import type { ListCommitmentsQuery } from './dto/list-commitments.query.js';
import type { UpdateCommitmentDto } from './dto/update-commitment.dto.js';

/**
 * Bills and other obligations. A commitment is a plan, not money: balances
 * change only when an occurrence is paid through a posted transaction.
 */
@Injectable()
export class CommitmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly generator: OccurrenceGeneratorService,
  ) {}

  async create(
    userId: string,
    input: CreateCommitmentDto,
  ): Promise<CommitmentView> {
    assertSupportedCurrency(input.currency);
    let created;
    try {
      created = await this.prisma.financialCommitment.create({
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
    await this.generator.generate(userId, created.id);
    return toCommitmentView(created);
  }

  /** The user's commitments, next due first (nextDueDate, then id). */
  async list(userId: string, query: ListCommitmentsQuery) {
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
    const rows = await this.prisma.financialCommitment.findMany({
      where: {
        userId,
        status: query.status,
        priority: query.priority,
        nextDueDate: start || end ? { gte: start, lte: end } : undefined,
        ...(after && {
          OR: [
            { nextDueDate: { gt: after.at } },
            { nextDueDate: after.at, id: { gt: after.id } },
          ],
        }),
      },
      orderBy: [{ nextDueDate: 'asc' }, { id: 'asc' }],
      take: limit + 1,
    });
    const page = toPage(rows, limit, (c) => ({ at: c.nextDueDate, id: c.id }));
    return { ...page, data: page.data.map(toCommitmentView) };
  }

  async get(userId: string, commitmentId: string): Promise<CommitmentView> {
    return toCommitmentView(await this.owned(userId, commitmentId));
  }

  /**
   * Edits an active or paused commitment. Only the plan changes: occurrences
   * already generated or paid keep their own amount and date (spec §11.7).
   */
  async update(
    userId: string,
    commitmentId: string,
    input: UpdateCommitmentDto,
  ): Promise<CommitmentView> {
    const current = await this.owned(userId, commitmentId);
    const { count } = await this.prisma.financialCommitment.updateMany({
      where: { id: current.id, userId, status: { in: OPEN_STATUSES } },
      data: {
        name: input.name,
        description: input.description,
        amount: input.amount === undefined ? undefined : BigInt(input.amount),
        frequency: input.frequency,
        priority: input.priority,
        isMandatory: input.isMandatory,
        nextDueDate:
          input.nextDueDate === undefined
            ? undefined
            : parseDateOnly(input.nextDueDate),
      },
    });
    if (count !== 1) throw closed();
    return this.get(userId, current.id);
  }

  pause(userId: string, commitmentId: string) {
    return this.transition(userId, commitmentId, ['ACTIVE'], 'PAUSED');
  }

  /** Reactivates the schedule and fills in its occurrences up to the horizon. */
  async resume(userId: string, commitmentId: string) {
    const view = await this.transition(
      userId,
      commitmentId,
      ['PAUSED'],
      'ACTIVE',
    );
    await this.generator.generate(userId, commitmentId);
    return view;
  }

  /** Ends the commitment; occurrences not yet paid are cancelled. */
  complete(userId: string, commitmentId: string) {
    return this.transition(userId, commitmentId, OPEN_STATUSES, 'COMPLETED');
  }

  /** Ends the commitment; occurrences not yet paid are cancelled. */
  cancel(userId: string, commitmentId: string) {
    return this.transition(userId, commitmentId, OPEN_STATUSES, 'CANCELLED');
  }

  /**
   * Moves the commitment from one of `from` to `to`. Repeating it is
   * harmless; any other starting status is 409. The record is never deleted.
   */
  private async transition(
    userId: string,
    commitmentId: string,
    from: readonly CommitmentStatus[],
    to: CommitmentStatus,
  ): Promise<CommitmentView> {
    const current = await this.owned(userId, commitmentId);
    if (current.status === to) return toCommitmentView(current);
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.financialCommitment.updateMany({
        where: { id: current.id, userId, status: { in: [...from] } },
        data: { status: to },
      });
      if (count !== 1) throw closed();
      if (to === 'COMPLETED' || to === 'CANCELLED') {
        await tx.scheduledEvent.updateMany({
          where: {
            commitmentId: current.id,
            userId,
            actualTransactionId: null,
            status: { in: ['EXPECTED', 'CONFIRMED', 'DELAYED', 'OVERDUE'] },
          },
          data: { status: 'CANCELLED' },
        });
      }
    });
    return this.get(userId, current.id);
  }

  protected async owned(userId: string, commitmentId: string) {
    const commitment = await this.prisma.financialCommitment.findFirst({
      where: { id: commitmentId, userId },
    });
    if (!commitment) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        'We could not find that commitment.',
        HttpStatus.NOT_FOUND,
      );
    }
    return commitment;
  }
}

/** Commitments that can still be edited, paused or resumed. */
export const OPEN_STATUSES = [
  'ACTIVE',
  'PAUSED',
] as const satisfies CommitmentStatus[];

export function closed() {
  return new AppException(
    ErrorCode.INVALID_FINANCIAL_STATE,
    'This commitment cannot change from its current status.',
    HttpStatus.CONFLICT,
  );
}
