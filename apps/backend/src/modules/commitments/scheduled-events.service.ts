import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import {
  decodeCursor,
  DEFAULT_PAGE_SIZE,
  toPage,
} from '../../common/http/pagination.js';
import { parseDateOnly } from '../../common/validation/date-only.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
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
  ) {}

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
    if (!event) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        'We could not find that scheduled event.',
        HttpStatus.NOT_FOUND,
      );
    }
    return toScheduledEventView(event);
  }
}
