import { Injectable } from '@nestjs/common';
import type { DbClient } from '../../infrastructure/database/db-client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { occurrencesBetween } from './domain/recurrence.js';
import type { SupportedFrequency } from './dto/create-commitment.dto.js';

const DAY_MS = 86_400_000;
/** How far ahead occurrences exist: the longest forecast (architecture §10.4). */
export const GENERATION_HORIZON_DAYS = 90;
/** How far back a schedule is filled in, e.g. for an overdue bill. */
export const GENERATION_LOOKBACK_DAYS = 90;

/** Today's calendar day (UTC midnight). */
export function today(now = new Date()): Date {
  return new Date(Math.floor(now.getTime() / DAY_MS) * DAY_MS);
}

/**
 * Turns active commitments into dated occurrences (scheduled events).
 *
 * Safe to run any number of times, concurrently too: one occurrence per
 * commitment per day is enforced by a unique index and skipped on conflict.
 * Only dates after a commitment's latest occurrence are added, so editing a
 * schedule never rewrites or duplicates occurrences already generated.
 */
@Injectable()
export class OccurrenceGeneratorService {
  constructor(private readonly prisma: PrismaService) {}

  /** Generates for the user's active commitments up to `through`. */
  async generateForUser(
    userId: string,
    through = this.defaultHorizon(),
    db: DbClient = this.prisma,
  ): Promise<number> {
    const commitments = await db.financialCommitment.findMany({
      where: { userId, status: 'ACTIVE' },
      select: { id: true },
    });
    let created = 0;
    for (const { id } of commitments) {
      created += await this.generate(userId, id, through, db);
    }
    return created;
  }

  /** Generates one active commitment's occurrences up to `through`. */
  async generate(
    userId: string,
    commitmentId: string,
    through = this.defaultHorizon(),
    db: DbClient = this.prisma,
  ): Promise<number> {
    const commitment = await db.financialCommitment.findFirst({
      where: { id: commitmentId, userId, status: 'ACTIVE' },
    });
    if (!commitment) return 0;
    const latest = await db.scheduledEvent.findFirst({
      where: { commitmentId },
      orderBy: { dueDate: 'desc' },
      select: { dueDate: true },
    });
    const lookback = new Date(
      today().getTime() - GENERATION_LOOKBACK_DAYS * DAY_MS,
    );
    const from = new Date(
      Math.max(
        lookback.getTime(),
        latest ? latest.dueDate.getTime() + DAY_MS : 0,
      ),
    );
    const dates = occurrencesBetween(
      commitment.nextDueDate,
      commitment.frequency as SupportedFrequency,
      from,
      through,
    );
    if (dates.length === 0) return 0;
    const { count } = await db.scheduledEvent.createMany({
      data: dates.map((dueDate) => ({
        userId,
        type: 'EXPENSE' as const,
        commitmentId,
        amount: commitment.amount,
        currency: commitment.currency,
        dueDate,
      })),
      skipDuplicates: true,
    });
    return count;
  }

  defaultHorizon(): Date {
    return new Date(today().getTime() + GENERATION_HORIZON_DAYS * DAY_MS);
  }
}
