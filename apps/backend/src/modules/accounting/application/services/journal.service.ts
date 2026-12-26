import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../../../common/exceptions/error-codes.js';
import type { DbClient } from '../../../../infrastructure/database/db-client.js';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { AccountingValidationError } from '../../domain/accounting.errors.js';
import type { JournalLineSpec } from '../../domain/journal-line.js';
import { assertBalanced } from '../../domain/services/journal-balance.js';
import {
  assertLedgerReferences,
  parseJournalLines,
  type RawJournalLine,
} from '../../domain/services/journal-lines.js';

export interface JournalEntryInput {
  description?: string | null;
  entryDate: Date;
  currency: string;
  lines: RawJournalLine[];
}

/**
 * Application service for journal entries. The only code that writes the
 * journal tables; other modules call it (architecture.md §8.9).
 */
@Injectable()
export class JournalService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Validates and stores a DRAFT entry for the user's business transaction.
   * Drafts never affect balances. Pass `db` to join the caller's transaction.
   */
  async createDraft(
    userId: string,
    transactionId: string,
    input: JournalEntryInput,
    db: DbClient = this.prisma,
  ) {
    const lines = await this.validate(userId, input, db);
    const owned = await db.transaction.findFirst({
      where: { id: transactionId, userId },
      select: { id: true },
    });
    if (!owned) throw notFound();

    return db.journalEntry.create({
      data: {
        userId,
        transactionId,
        description: input.description ?? null,
        currency: input.currency,
        entryDate: input.entryDate,
        lines: {
          create: lines.map((l) => ({
            ledgerAccountId: l.ledgerAccountId,
            debitAmount: l.side === 'DEBIT' ? l.amount.amount : 0n,
            creditAmount: l.side === 'CREDIT' ? l.amount.amount : 0n,
            currency: l.amount.currency.code,
          })),
        },
      },
      include: { lines: true },
    });
  }

  /**
   * Posts a DRAFT entry: re-validates its stored lines, then flips the status
   * with a conditional update so concurrent attempts cannot post twice.
   * Runs atomically (inside `db` if given, else its own transaction).
   */
  post(userId: string, entryId: string, db?: DbClient) {
    return db
      ? this.postWithin(userId, entryId, db)
      : this.prisma.$transaction((tx) => this.postWithin(userId, entryId, tx));
  }

  private async postWithin(userId: string, entryId: string, db: DbClient) {
    const entry = await db.journalEntry.findFirst({
      where: { id: entryId, userId },
      include: { lines: true },
    });
    if (!entry) throw notFound();
    if (entry.status !== 'DRAFT') throw alreadyPosted();

    await this.validate(
      userId,
      {
        description: entry.description,
        entryDate: entry.entryDate,
        currency: entry.currency,
        lines: entry.lines,
      },
      db,
    );

    const postedAt = new Date();
    const { count } = await db.journalEntry.updateMany({
      where: { id: entryId, userId, status: 'DRAFT' },
      data: { status: 'POSTED', postedAt },
    });
    if (count !== 1) throw alreadyPosted();
    return { ...entry, status: 'POSTED' as const, postedAt };
  }

  /** Full validation: line shape, ledger references and balance. */
  private async validate(
    userId: string,
    input: JournalEntryInput,
    db: DbClient,
  ): Promise<JournalLineSpec[]> {
    try {
      const lines = parseJournalLines(input.lines);
      const accounts = await db.ledgerAccount.findMany({
        where: {
          userId,
          id: { in: [...new Set(lines.map((l) => l.ledgerAccountId))] },
        },
        select: {
          id: true,
          currency: true,
          isActive: true,
          isSystem: true,
          code: true,
        },
      });
      assertLedgerReferences(lines, accounts);
      assertBalanced(lines);
      return lines;
    } catch (error) {
      throw toAppException(error);
    }
  }
}

export function toAppException(error: unknown): unknown {
  if (error instanceof AccountingValidationError) {
    return new AppException(
      ErrorCode.ACCOUNTING_VALIDATION_FAILED,
      error.message,
      HttpStatus.UNPROCESSABLE_ENTITY,
      error.details,
    );
  }
  return error;
}

function alreadyPosted() {
  return new AppException(
    ErrorCode.TRANSACTION_ALREADY_POSTED,
    'This entry has already been posted.',
    HttpStatus.CONFLICT,
  );
}

function notFound() {
  return new AppException(
    ErrorCode.RESOURCE_NOT_FOUND,
    'We could not find that record.',
    HttpStatus.NOT_FOUND,
  );
}
