import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import {
  decodeCursor,
  DEFAULT_PAGE_SIZE,
  toPage,
} from '../../common/http/pagination.js';
import { parseDateOnly } from '../../common/validation/date-only.js';
import type { FinancialEventStatus } from '../../generated/prisma/enums.js';
import type { DbClient } from '../../infrastructure/database/db-client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { IdempotencyService } from '../../infrastructure/idempotency/idempotency.service.js';
import { TransactionsService } from '../transactions/transactions.service.js';
import type { PayScheduledEventDto } from './dto/pay-scheduled-event.dto.js';
import type { ListScheduledEventsQuery } from './dto/list-scheduled-events.query.js';
import { OccurrenceGeneratorService } from './occurrence-generator.service.js';
import {
  toScheduledEventView,
  type ScheduledEventView,
} from './scheduled-event.view.js';

const WITH_NAME = { commitment: { select: { name: true } } } as const;

/** Individual upcoming occurrences (api-specification.md §12). */
@Injectable()
export class ScheduledEventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly generator: OccurrenceGeneratorService,
    private readonly transactions: TransactionsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /**
   * Pays an occurrence (spec §12.3): records the actual expense transaction
   * and its journal entry, marks the occurrence PAID and links the two,
   * atomically. Balances change only through that posted transaction.
   *
   * Idempotent: paying again returns the original payment; a row lock
   * serialises concurrent payments, so the money is recorded once.
   */
  pay(
    userId: string,
    eventId: string,
    input: PayScheduledEventDto,
    idempotencyKey?: string,
  ): Promise<PaymentView> {
    const write = (tx: DbClient) => this.payWithin(tx, userId, eventId, input);
    return idempotencyKey === undefined
      ? this.prisma.$transaction(write)
      : this.idempotency.run(
          userId,
          idempotencyKey,
          'scheduled-events.pay',
          [eventId, input],
          write,
        );
  }

  private async payWithin(
    tx: DbClient,
    userId: string,
    eventId: string,
    input: PayScheduledEventDto,
  ): Promise<PaymentView> {
    // Lock the row: a concurrent payment waits, then sees PAID.
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM scheduled_events
      WHERE id = ${eventId}::uuid AND user_id = ${userId}::uuid
      FOR UPDATE`;
    if (locked.length === 0) throw notFound();
    const event = await tx.scheduledEvent.findUniqueOrThrow({
      where: { id: eventId },
      include: { ...WITH_NAME, actualTransaction: true },
    });
    if (event.status === 'PAID' && event.actualTransaction) {
      return toPaymentView(event.id, event.actualTransaction);
    }
    if (event.type !== 'EXPENSE' || !PAYABLE.includes(event.status)) {
      throw new AppException(
        ErrorCode.INVALID_FINANCIAL_STATE,
        event.type === 'EXPENSE'
          ? 'This occurrence has been cancelled and cannot be paid.'
          : 'Expected income is confirmed through its receipt workflow.',
        HttpStatus.CONFLICT,
      );
    }
    const transaction = await this.transactions.createWithin(tx, userId, {
      accountId: input.accountId,
      categoryId: input.categoryId,
      type: 'EXPENSE',
      amount: input.amount ?? event.amount.toString(),
      currency: event.currency,
      description:
        input.description ?? event.commitment?.name ?? 'Scheduled payment',
      transactionDate: (input.paidAt
        ? new Date(input.paidAt)
        : new Date()
      ).toISOString(),
    });
    await tx.scheduledEvent.update({
      where: { id: event.id },
      data: { status: 'PAID', actualTransactionId: transaction.id },
    });
    return toPaymentView(
      event.id,
      await tx.transaction.findUniqueOrThrow({ where: { id: transaction.id } }),
    );
  }

  /** Occurrences due soonest first; generates any due up to the horizon. */
  async list(userId: string, query: ListScheduledEventsQuery) {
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
    await this.generator.generateForUser(userId);
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;
    const after = query.cursor ? decodeCursor(query.cursor) : null;
    const rows = await this.prisma.scheduledEvent.findMany({
      where: {
        userId,
        status: query.status,
        ...(query.open && { AND: [{ status: { in: PAYABLE } }] }),
        dueDate: start || end ? { gte: start, lte: end } : undefined,
        ...(after && {
          OR: [
            { dueDate: { gt: after.at } },
            { dueDate: after.at, id: { gt: after.id } },
          ],
        }),
      },
      include: WITH_NAME,
      orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
      take: limit + 1,
    });
    const page = toPage(rows, limit, (e) => ({ at: e.dueDate, id: e.id }));
    return { ...page, data: page.data.map(toScheduledEventView) };
  }

  async get(userId: string, eventId: string): Promise<ScheduledEventView> {
    const event = await this.prisma.scheduledEvent.findFirst({
      where: { id: eventId, userId },
      include: WITH_NAME,
    });
    if (!event) throw notFound();
    return toScheduledEventView(event);
  }
}

const PAYABLE: FinancialEventStatus[] = [
  'EXPECTED',
  'CONFIRMED',
  'DELAYED',
  'OVERDUE',
];

export interface PaymentView {
  eventId: string;
  transactionId: string;
  status: 'PAID';
  /** What was paid, in minor units. */
  amount: string;
  currency: string;
  paidAt: Date;
}

function toPaymentView(
  eventId: string,
  t: { id: string; amount: bigint; currency: string; transactionDate: Date },
): PaymentView {
  return {
    eventId,
    transactionId: t.id,
    status: 'PAID',
    amount: t.amount.toString(),
    currency: t.currency,
    paidAt: t.transactionDate,
  };
}

function notFound() {
  return new AppException(
    ErrorCode.RESOURCE_NOT_FOUND,
    'We could not find that scheduled event.',
    HttpStatus.NOT_FOUND,
  );
}
