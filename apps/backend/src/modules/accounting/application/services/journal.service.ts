import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../../../common/exceptions/error-codes.js';
import type { DbClient } from '../../../../infrastructure/database/db-client.js';
import { Prisma } from '../../../../generated/prisma/client.js';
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
    reversalOfId?: string,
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
        reversalOfId: reversalOfId ?? null,
        lines: {
          create: lines.map(toLineRow),
        },
      },
      include: { lines: true },
    });
  }

  /**
   * Replaces a DRAFT entry's content. Posted entries are immutable: they can
   * only be corrected by a reversal (409 TRANSACTION_ALREADY_POSTED).
   */
  updateDraft(
    userId: string,
    entryId: string,
    input: JournalEntryInput,
    db?: DbClient,
  ) {
    const run = async (tx: DbClient) => {
      const lines = await this.validate(userId, input, tx);
      // Conditional on DRAFT so a concurrent post cannot be overwritten.
      const { count } = await tx.journalEntry.updateMany({
        where: { id: entryId, userId, status: 'DRAFT' },
        data: {
          description: input.description ?? null,
          entryDate: input.entryDate,
          currency: input.currency,
        },
      });
      if (count !== 1) {
        const exists = await tx.journalEntry.findFirst({
          where: { id: entryId, userId },
          select: { id: true },
        });
        throw exists ? alreadyPosted() : notFound();
      }
      await tx.journalLine.deleteMany({ where: { journalEntryId: entryId } });
      await tx.journalLine.createMany({
        data: lines.map((l) => ({
          journalEntryId: entryId,
          ...toLineRow(l),
        })),
      });
      return tx.journalEntry.findUniqueOrThrow({
        where: { id: entryId },
        include: { lines: true },
      });
    };
    return db ? run(db) : this.prisma.$transaction(run);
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

  /**
   * Reverses a POSTED entry: creates and posts a new entry with every debit
   * and credit swapped, linked via `reversalOfId`, recorded against the
   * user's reversal transaction. The original entry is left unchanged.
   */
  reverse(
    userId: string,
    entryId: string,
    reversalTransactionId: string,
    options: { entryDate?: Date; description?: string } = {},
    db?: DbClient,
  ) {
    const run = async (tx: DbClient) => {
      const original = await tx.journalEntry.findFirst({
        where: { id: entryId, userId },
        include: { lines: true, reversedBy: { select: { id: true } } },
      });
      if (!original) throw notFound();
      if (original.reversedBy) throw alreadyReversed();
      if (original.status !== 'POSTED' || original.reversalOfId) {
        throw new AppException(
          ErrorCode.INVALID_REVERSAL,
          original.reversalOfId
            ? 'A reversal cannot itself be reversed.'
            : 'Only posted entries can be reversed.',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
      let draft;
      try {
        draft = await this.createDraft(
          userId,
          reversalTransactionId,
          {
            description:
              options.description ??
              `Reversal of ${original.description ?? 'entry'}`,
            entryDate: options.entryDate ?? new Date(),
            currency: original.currency,
            lines: original.lines.map((l) => ({
              ledgerAccountId: l.ledgerAccountId,
              debitAmount: l.creditAmount,
              creditAmount: l.debitAmount,
              currency: l.currency,
            })),
          },
          tx,
          original.id,
        );
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          throw alreadyReversed();
        }
        throw error;
      }
      return this.postWithin(userId, draft.id, tx);
    };
    return db ? run(db) : this.prisma.$transaction(run);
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

function toLineRow(l: JournalLineSpec) {
  return {
    ledgerAccountId: l.ledgerAccountId,
    debitAmount: l.side === 'DEBIT' ? l.amount.amount : 0n,
    creditAmount: l.side === 'CREDIT' ? l.amount.amount : 0n,
    currency: l.amount.currency.code,
  };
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

function alreadyReversed() {
  return new AppException(
    ErrorCode.TRANSACTION_ALREADY_REVERSED,
    'This entry has already been reversed.',
    HttpStatus.CONFLICT,
  );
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
