import { HttpStatus, Injectable } from '@nestjs/common';
import type { JournalEntryStatus } from '../../generated/prisma/enums.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import type { DbClient } from '../../infrastructure/database/db-client.js';
import {
  decodeCursor,
  DEFAULT_PAGE_SIZE,
  toPage,
} from '../../common/http/pagination.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { IdempotencyService } from '../../infrastructure/idempotency/idempotency.service.js';
import {
  JournalService,
  toAppException,
} from '../accounting/application/services/journal.service.js';
import { SystemAccountCode } from '../accounting/domain/chart-of-accounts.js';
import type { RawJournalLine } from '../accounting/domain/services/journal-lines.js';
import {
  expenseLines,
  incomeLines,
  transferLines,
} from './domain/journal-mapping.js';
import type {
  CreateTransactionDto,
  CreateTransferDto,
} from './dto/create-transaction.dto.js';
import type { ListTransactionsQuery } from './dto/list-transactions.query.js';
import type { CorrectTransactionDto } from './dto/reverse-transaction.dto.js';
import { toTransactionView, type TransactionView } from './transaction.view.js';

export interface TransactionDetailView extends TransactionView {
  /** How the ledger currently reflects this transaction. */
  accounting: {
    journalEntryId: string | null;
    status: JournalEntryStatus | 'NOT_POSTED';
    postedAt: Date | null;
    /** Set once this transaction has been reversed. */
    reversedByTransactionId: string | null;
    /** Set on a reversal: the transaction it reverses. */
    reversalOfTransactionId: string | null;
  };
}

export interface ReversalView {
  originalTransactionId: string;
  reversalTransactionId: string;
  status: 'REVERSED';
}

export interface CorrectionView extends ReversalView {
  replacement: TransactionView;
}

/** One line of an adjustment, by ledger role (see recordAdjustmentWithin). */
export interface Posting {
  /** The transaction's own account, or a system account code. */
  ledger:
    'ACCOUNT' | (typeof SystemAccountCode)[keyof typeof SystemAccountCode];
  side: 'DEBIT' | 'CREDIT';
  amount: bigint;
}

export interface TransferView {
  transferGroupId: string;
  transactionId: string;
  sourceAccountId: string;
  destinationAccountId: string;
  amount: string;
  currency: string;
  status: string;
  transactionDate: Date;
}

/**
 * Application-facing financial activity. Every write goes through the
 * accounting module's JournalService so the ledger stays the source of truth.
 * A transaction and its posted journal entry are committed together.
 */
@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    readonly journal: JournalService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** Runs a write once per Idempotency-Key (if given), atomically. */
  private once<T extends object>(
    userId: string,
    key: string | undefined,
    operation: string,
    payload: unknown,
    write: (tx: DbClient) => Promise<T>,
  ): Promise<T> {
    return key === undefined
      ? this.prisma.$transaction(write)
      : this.idempotency.run(userId, key, operation, payload, write);
  }

  /** Records income or an expense and posts it (api-specification.md §8.1). */
  create(
    userId: string,
    input: CreateTransactionDto,
    idempotencyKey?: string,
  ): Promise<TransactionView> {
    return this.once(
      userId,
      idempotencyKey,
      'transactions.create',
      input,
      (tx) => this.createWithin(tx, userId, input, idempotencyKey),
    );
  }

  /**
   * Records and posts income or an expense inside the caller's database
   * transaction (for workflows such as confirming expected income).
   */
  async createWithin(
    tx: DbClient,
    userId: string,
    input: CreateTransactionDto,
    idempotencyKey?: string,
  ): Promise<TransactionView> {
    const amount = BigInt(input.amount);
    const account = await this.usableAccount(
      tx,
      userId,
      input.accountId,
      input.currency,
      'accountId',
    );
    if (input.categoryId) {
      await this.assertCategory(tx, userId, input.categoryId, input.type);
    }
    const counterCode =
      input.type === 'INCOME'
        ? SystemAccountCode.INCOME
        : SystemAccountCode.EXPENSES;
    const counter = await this.systemLedger(
      tx,
      userId,
      counterCode,
      input.currency,
    );
    const posting = {
      amount,
      currency: input.currency,
      accountLedgerId: account.ledgerId,
    };
    const lines =
      input.type === 'INCOME'
        ? incomeLines({ ...posting, incomeLedgerId: counter })
        : expenseLines({ ...posting, expenseLedgerId: counter });

    const transaction = await tx.transaction.create({
      data: {
        userId,
        accountId: account.id,
        categoryId: input.categoryId ?? null,
        type: input.type,
        status: 'POSTED',
        source: input.source ?? 'MANUAL',
        amount,
        currency: input.currency,
        description: input.description ?? null,
        transactionDate: new Date(input.transactionDate),
        idempotencyKey: idempotencyKey ?? null,
      },
    });
    await this.postEntry(tx, userId, transaction.id, lines, input);
    return toTransactionView(transaction);
  }

  /**
   * Records and posts an ADJUSTMENT on one of the user's accounts with the
   * given lines, inside the caller's database transaction (for workflows
   * whose accounting is neither plain income nor expense, such as debts).
   * Each line names its ledger by role: the account itself, or a system
   * account code. The entry must balance, as always.
   */
  async recordAdjustmentWithin(
    tx: DbClient,
    userId: string,
    input: {
      accountId: string;
      amount: bigint;
      currency: string;
      description: string;
      transactionDate: Date;
    },
    postings: readonly Posting[],
  ): Promise<TransactionView> {
    const account = await this.usableAccount(
      tx,
      userId,
      input.accountId,
      input.currency,
      'accountId',
    );
    const lines: RawJournalLine[] = [];
    for (const p of postings) {
      const ledgerAccountId =
        p.ledger === 'ACCOUNT'
          ? account.ledgerId
          : await this.systemLedger(tx, userId, p.ledger, input.currency);
      const amount = p.amount.toString();
      lines.push(
        p.side === 'DEBIT'
          ? { ledgerAccountId, debitAmount: amount, currency: input.currency }
          : { ledgerAccountId, creditAmount: amount, currency: input.currency },
      );
    }
    const transaction = await tx.transaction.create({
      data: {
        userId,
        accountId: account.id,
        type: 'ADJUSTMENT',
        status: 'POSTED',
        source: 'MANUAL',
        amount: input.amount,
        currency: input.currency,
        description: input.description,
        transactionDate: input.transactionDate,
      },
    });
    await this.postEntry(tx, userId, transaction.id, lines, {
      currency: input.currency,
      description: input.description,
      transactionDate: input.transactionDate.toISOString(),
    });
    return toTransactionView(transaction);
  }

  /**
   * Undoes a posted transaction (§8.5): a new posted transaction whose entry
   * swaps every debit and credit. The original stays, marked REVERSED.
   */
  reverse(
    userId: string,
    transactionId: string,
    reason?: string,
  ): Promise<ReversalView> {
    return this.prisma.$transaction((tx) =>
      this.reverseWithin(tx, userId, transactionId, reason),
    );
  }

  /**
   * Corrects a posted income or expense: reverses it and records the
   * replacement, atomically. The original remains auditable.
   */
  correct(
    userId: string,
    transactionId: string,
    input: CorrectTransactionDto,
  ): Promise<CorrectionView> {
    return this.prisma.$transaction(async (tx) => {
      const reversal = await this.reverseWithin(
        tx,
        userId,
        transactionId,
        input.reason ?? 'Corrected',
      );
      const replacement = await this.createWithin(
        tx,
        userId,
        input.replacement,
      );
      return { ...reversal, replacement };
    });
  }

  private async reverseWithin(
    tx: DbClient,
    userId: string,
    transactionId: string,
    reason?: string,
  ): Promise<ReversalView> {
    const original = await tx.transaction.findFirst({
      where: { id: transactionId, userId },
      include: {
        journalEntry: { select: { id: true } },
        reversalOf: { select: { id: true } },
      },
    });
    if (!original) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        'We could not find that record.',
        HttpStatus.NOT_FOUND,
      );
    }
    if (original.reversedById || original.status === 'REVERSED') {
      throw alreadyReversed();
    }
    if (
      original.status !== 'POSTED' ||
      !original.journalEntry ||
      original.reversalOf
    ) {
      throw new AppException(
        ErrorCode.INVALID_REVERSAL,
        original.reversalOf
          ? 'A reversal cannot itself be reversed.'
          : 'Only posted transactions can be reversed.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    const now = new Date();
    const description = `Reversal${reason ? `: ${reason}` : ''}`;
    const reversal = await tx.transaction.create({
      data: {
        userId,
        accountId: original.accountId,
        destinationAccountId: original.destinationAccountId,
        categoryId: original.categoryId,
        type: original.type,
        status: 'POSTED',
        source: original.source,
        amount: original.amount,
        currency: original.currency,
        description,
        transactionDate: now,
        transferGroupId: original.transferGroupId,
      },
    });
    await this.journal.reverse(
      userId,
      original.journalEntry.id,
      reversal.id,
      { entryDate: now, description },
      tx,
    );
    // Conditional: a concurrent reversal of the same original loses here.
    const { count } = await tx.transaction.updateMany({
      where: { id: original.id, userId, status: 'POSTED', reversedById: null },
      data: { status: 'REVERSED', reversedById: reversal.id },
    });
    if (count !== 1) throw alreadyReversed();
    return {
      originalTransactionId: original.id,
      reversalTransactionId: reversal.id,
      status: 'REVERSED',
    };
  }

  /** Moves money between two of the user's accounts (api-specification.md §8.6). */
  createTransfer(
    userId: string,
    input: CreateTransferDto,
    idempotencyKey?: string,
  ): Promise<TransferView> {
    return this.once(
      userId,
      idempotencyKey,
      'transactions.transfer',
      input,
      (tx) => this.createTransferWithin(tx, userId, input, idempotencyKey),
    );
  }

  /**
   * Records and posts a transfer inside the caller's database transaction
   * (for workflows such as savings contributions).
   */
  async createTransferWithin(
    tx: DbClient,
    userId: string,
    input: CreateTransferDto,
    idempotencyKey?: string,
  ): Promise<TransferView> {
    const amount = BigInt(input.amount);
    const source = await this.usableAccount(
      tx,
      userId,
      input.sourceAccountId,
      input.currency,
      'sourceAccountId',
    );
    const destination = await this.usableAccount(
      tx,
      userId,
      input.destinationAccountId,
      input.currency,
      'destinationAccountId',
    );
    let lines: RawJournalLine[];
    try {
      lines = transferLines({
        amount,
        currency: input.currency,
        sourceLedgerId: source.ledgerId,
        destinationLedgerId: destination.ledgerId,
      });
    } catch (error) {
      throw toAppException(error);
    }
    const transaction = await tx.transaction.create({
      data: {
        userId,
        accountId: source.id,
        destinationAccountId: destination.id,
        type: 'TRANSFER',
        status: 'POSTED',
        source: 'MANUAL',
        amount,
        currency: input.currency,
        description: input.description ?? null,
        transactionDate: new Date(input.transactionDate),
        transferGroupId: crypto.randomUUID(),
        idempotencyKey: idempotencyKey ?? null,
      },
    });
    await this.postEntry(tx, userId, transaction.id, lines, input);
    return {
      transferGroupId: transaction.transferGroupId!,
      transactionId: transaction.id,
      sourceAccountId: transaction.accountId,
      destinationAccountId: transaction.destinationAccountId!,
      amount: transaction.amount.toString(),
      currency: transaction.currency,
      status: transaction.status,
      transactionDate: transaction.transactionDate,
    };
  }

  /**
   * The user's transactions, newest first (transaction date, then id),
   * filtered and cursor-paginated (api-specification.md §8.2).
   */
  async list(userId: string, query: ListTransactionsQuery) {
    const range = dateRange(query.startDate, query.endDate);
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;
    const after = query.cursor ? decodeCursor(query.cursor) : null;
    const and: Prisma.TransactionWhereInput[] = [];
    if (query.accountId) {
      and.push({
        OR: [
          { accountId: query.accountId },
          { destinationAccountId: query.accountId },
        ],
      });
    }
    if (after) {
      and.push({
        OR: [
          { transactionDate: { lt: after.at } },
          { transactionDate: after.at, id: { lt: after.id } },
        ],
      });
    }
    const rows = await this.prisma.transaction.findMany({
      where: {
        userId,
        type: query.type,
        categoryId: query.categoryId,
        transactionDate: range,
        AND: and,
      },
      orderBy: [{ transactionDate: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      include: { reversalOf: { select: { id: true } } },
    });
    const page = toPage(rows, limit, (t) => ({
      at: t.transactionDate,
      id: t.id,
    }));
    return { ...page, data: page.data.map(toTransactionView) };
  }

  /**
   * Deletes a DRAFT transaction and its draft journal entry. Posted and
   * reversed transactions stay forever; they are corrected by reversal.
   */
  remove(userId: string, transactionId: string) {
    return this.prisma.$transaction(async (tx) => {
      const t = await tx.transaction.findFirst({
        where: { id: transactionId, userId },
        select: { id: true, status: true },
      });
      if (!t) {
        throw new AppException(
          ErrorCode.RESOURCE_NOT_FOUND,
          'We could not find that record.',
          HttpStatus.NOT_FOUND,
        );
      }
      if (t.status !== 'DRAFT') {
        throw new AppException(
          ErrorCode.TRANSACTION_ALREADY_POSTED,
          'Recorded transactions cannot be deleted. Reverse it instead.',
          HttpStatus.CONFLICT,
        );
      }
      await tx.journalLine.deleteMany({
        where: { journalEntry: { transactionId: t.id, status: 'DRAFT' } },
      });
      await tx.journalEntry.deleteMany({
        where: { transactionId: t.id, status: 'DRAFT' },
      });
      await tx.transaction.delete({ where: { id: t.id } });
      return { id: t.id, deleted: true as const };
    });
  }

  /** One of the user's transactions with its accounting status (§8.3). */
  async get(
    userId: string,
    transactionId: string,
  ): Promise<TransactionDetailView> {
    const t = await this.prisma.transaction.findFirst({
      where: { id: transactionId, userId },
      include: {
        journalEntry: { select: { id: true, status: true, postedAt: true } },
        reversalOf: { select: { id: true } },
      },
    });
    if (!t) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        'We could not find that record.',
        HttpStatus.NOT_FOUND,
      );
    }
    return {
      ...toTransactionView(t),
      accounting: {
        journalEntryId: t.journalEntry?.id ?? null,
        status: t.journalEntry?.status ?? 'NOT_POSTED',
        postedAt: t.journalEntry?.postedAt ?? null,
        reversedByTransactionId: t.reversedById,
        reversalOfTransactionId: t.reversalOf?.id ?? null,
      },
    };
  }

  private async postEntry(
    tx: DbClient,
    userId: string,
    transactionId: string,
    lines: RawJournalLine[],
    input: { currency: string; description?: string; transactionDate: string },
  ) {
    const draft = await this.journal.createDraft(
      userId,
      transactionId,
      {
        description: input.description ?? null,
        entryDate: new Date(input.transactionDate),
        currency: input.currency,
        lines,
      },
      tx,
    );
    await this.journal.post(userId, draft.id, tx);
  }

  /** The user's account, active, in the given currency, with its ledger id. */
  private async usableAccount(
    tx: DbClient,
    userId: string,
    accountId: string,
    currency: string,
    field: string,
  ) {
    const account = await tx.account.findFirst({
      where: { id: accountId, userId },
      include: { ledgerAccount: { select: { id: true } } },
    });
    if (!account || !account.ledgerAccount) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        'We could not find that account.',
        HttpStatus.NOT_FOUND,
        [{ field, message: 'Unknown account.' }],
      );
    }
    if (!account.isActive) {
      throw new AppException(
        ErrorCode.ACCOUNT_INACTIVE,
        `${account.name} is inactive. Reactivate it to record money there.`,
        HttpStatus.UNPROCESSABLE_ENTITY,
        [{ field, message: 'Account is inactive.' }],
      );
    }
    if (account.currency !== currency) {
      throw new AppException(
        ErrorCode.ACCOUNT_CURRENCY_MISMATCH,
        `${account.name} holds ${account.currency}, not ${currency}.`,
        HttpStatus.UNPROCESSABLE_ENTITY,
        [{ field: 'currency', message: `Use ${account.currency}.` }],
      );
    }
    return { id: account.id, ledgerId: account.ledgerAccount.id };
  }

  private async assertCategory(
    tx: DbClient,
    userId: string,
    categoryId: string,
    type: 'INCOME' | 'EXPENSE',
  ) {
    const category = await tx.transactionCategory.findFirst({
      where: { id: categoryId, userId },
      select: { type: true, isActive: true },
    });
    if (!category) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        'We could not find that category.',
        HttpStatus.NOT_FOUND,
        [{ field: 'categoryId', message: 'Unknown category.' }],
      );
    }
    if (category.type !== type || !category.isActive) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        category.isActive
          ? `That is not an ${type.toLowerCase()} category.`
          : 'That category is no longer in use.',
        HttpStatus.UNPROCESSABLE_ENTITY,
        [{ field: 'categoryId', message: 'Choose a matching category.' }],
      );
    }
  }

  private async systemLedger(
    tx: DbClient,
    userId: string,
    code: string,
    currency: string,
  ) {
    const ledger = await tx.ledgerAccount.findFirst({
      where: { userId, code, currency },
      select: { id: true },
    });
    if (!ledger) {
      throw new AppException(
        ErrorCode.ACCOUNTING_VALIDATION_FAILED,
        'Your chart of accounts is incomplete.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    return ledger.id;
  }
}

/** [startDate 00:00, day after endDate 00:00) in UTC; both ends optional. */
function dateRange(startDate?: string, endDate?: string) {
  if (!startDate && !endDate) return undefined;
  const start = startDate ? new Date(`${startDate}T00:00:00Z`) : undefined;
  const end = endDate ? new Date(`${endDate}T00:00:00Z`) : undefined;
  if (end) end.setUTCDate(end.getUTCDate() + 1);
  // Reject impossible days (2026-02-31 would silently roll over).
  const realDay = (day: string | undefined, d: Date | undefined) =>
    !day || (!!d && !isNaN(d.getTime()) && d.toISOString().startsWith(day));
  const invalid =
    !realDay(startDate, start) ||
    !realDay(endDate, endDate ? new Date(`${endDate}T00:00:00Z`) : undefined);
  if (invalid || (start && end && start >= end)) {
    throw new AppException(
      ErrorCode.VALIDATION_ERROR,
      'Choose a valid date range: the start must not be after the end.',
      HttpStatus.BAD_REQUEST,
      [{ field: 'startDate', message: 'Invalid date range.' }],
    );
  }
  return { gte: start, lt: end };
}

function alreadyReversed() {
  return new AppException(
    ErrorCode.TRANSACTION_ALREADY_REVERSED,
    'This transaction has already been reversed.',
    HttpStatus.CONFLICT,
  );
}
