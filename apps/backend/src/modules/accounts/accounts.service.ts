import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import { isSupportedCurrency } from '../../common/money/currencies.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { ChartOfAccountsService } from '../accounting/application/services/chart-of-accounts.service.js';
import { JournalService } from '../accounting/application/services/journal.service.js';
import { LedgerBalanceService } from '../accounting/application/services/ledger-balance.service.js';
import { SystemAccountCode } from '../accounting/domain/chart-of-accounts.js';
import type { DbClient } from '../../infrastructure/database/db-client.js';
import type { CreateAccountDto } from './dto/create-account.dto.js';
import type { ListAccountsQuery } from './dto/list-accounts.query.js';
import type { AccountHistoryQuery } from './dto/account-history.query.js';
import {
  decodeCursor,
  DEFAULT_PAGE_SIZE,
  toPage,
} from '../../common/http/pagination.js';
import type { UpdateAccountDto } from './dto/update-account.dto.js';

export interface AccountView {
  id: string;
  name: string;
  accountType: string;
  currency: string;
  /** Minor units, serialized as a string. */
  openingBalance: string;
  isActive: boolean;
}

export interface AccountTransactionView {
  id: string;
  type: string;
  status: string;
  source: string;
  /** Minor units, serialized as a string. */
  amount: string;
  currency: string;
  description: string | null;
  categoryId: string | null;
  transferGroupId: string | null;
  transactionDate: Date;
  createdAt: Date;
}

export interface AccountWithBalanceView extends AccountView {
  /** Current balance from posted ledger activity, minor units as a string. */
  balance: string;
}

type AccountRow = Prisma.AccountGetPayload<object>;

@Injectable()
export class AccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chart: ChartOfAccountsService,
    private readonly journal: JournalService,
    private readonly ledgerBalances: LedgerBalanceService,
  ) {}

  /** Creates a financial account together with its ledger account. */
  async create(userId: string, input: CreateAccountDto): Promise<AccountView> {
    assertSupportedCurrency(input.currency);
    const openingBalance = BigInt(input.openingBalance ?? '0');
    try {
      const account = await this.prisma.$transaction(async (tx) => {
        const created = await tx.account.create({
          data: {
            userId,
            name: input.name,
            accountType: input.accountType,
            currency: input.currency,
            openingBalance,
          },
        });
        const ledger = await this.chart.createFinancialAccountLedger(
          created,
          tx,
        );
        if (openingBalance > 0n) {
          await this.postOpeningBalance(created, ledger.id, tx);
        }
        return created;
      });
      return toView(account);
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
   * Records money already in a new account: a SYSTEM adjustment transaction
   * whose posted entry debits the account and credits opening balance equity.
   */
  private async postOpeningBalance(
    account: AccountRow,
    ledgerAccountId: string,
    tx: DbClient,
  ) {
    const equity = await tx.ledgerAccount.findFirst({
      where: {
        userId: account.userId,
        code: SystemAccountCode.OPENING_BALANCE_EQUITY,
        currency: account.currency,
      },
      select: { id: true },
    });
    if (!equity) {
      throw new AppException(
        ErrorCode.ACCOUNTING_VALIDATION_FAILED,
        'Opening balance equity is missing from your chart of accounts.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    const amount = account.openingBalance.toString();
    const transaction = await tx.transaction.create({
      data: {
        userId: account.userId,
        accountId: account.id,
        type: 'ADJUSTMENT',
        source: 'SYSTEM',
        status: 'POSTED',
        amount: account.openingBalance,
        currency: account.currency,
        description: 'Opening balance',
        transactionDate: account.createdAt,
      },
    });
    const draft = await this.journal.createDraft(
      account.userId,
      transaction.id,
      {
        description: `Opening balance: ${account.name}`,
        entryDate: account.createdAt,
        currency: account.currency,
        lines: [
          { ledgerAccountId, debitAmount: amount, currency: account.currency },
          {
            ledgerAccountId: equity.id,
            creditAmount: amount,
            currency: account.currency,
          },
        ],
      },
      tx,
    );
    await this.journal.post(account.userId, draft.id, tx);
  }

  /** The user's accounts, oldest first, optionally filtered. */
  async list(
    userId: string,
    query: ListAccountsQuery,
  ): Promise<AccountWithBalanceView[]> {
    const accounts = await this.prisma.account.findMany({
      where: {
        userId,
        isActive: query.active,
        accountType: query.accountType,
        currency: query.currency,
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: { ledgerAccount: { select: { id: true } } },
    });
    return this.withBalances(userId, accounts);
  }

  /** One of the user's accounts; another user's account is a 404. */
  async get(
    userId: string,
    accountId: string,
  ): Promise<AccountWithBalanceView> {
    const account = await this.prisma.account.findFirst({
      where: { id: accountId, userId },
      include: { ledgerAccount: { select: { id: true } } },
    });
    if (!account) throw notFound();
    const [view] = await this.withBalances(userId, [account]);
    return view!;
  }

  /**
   * Transactions recorded against one of the user's accounts, by transaction
   * date (ties broken by id), newest first unless `order=asc`.
   */
  async history(userId: string, accountId: string, query: AccountHistoryQuery) {
    const owned = await this.prisma.account.findFirst({
      where: { id: accountId, userId },
      select: { id: true },
    });
    if (!owned) throw notFound();

    const limit = query.limit ?? DEFAULT_PAGE_SIZE;
    const dir = query.order ?? 'desc';
    const cmp = dir === 'desc' ? 'lt' : 'gt';
    const after = query.cursor ? decodeCursor(query.cursor) : null;
    const rows = await this.prisma.transaction.findMany({
      where: {
        userId,
        accountId,
        ...(after && {
          OR: [
            { transactionDate: { [cmp]: after.at } },
            { transactionDate: after.at, id: { [cmp]: after.id } },
          ],
        }),
      },
      orderBy: [{ transactionDate: dir }, { id: dir }],
      take: limit + 1,
    });
    const page = toPage(rows, limit, (t) => ({
      at: t.transactionDate,
      id: t.id,
    }));
    return { ...page, data: page.data.map(toTransactionView) };
  }

  private async withBalances(
    userId: string,
    accounts: (AccountRow & { ledgerAccount: { id: string } | null })[],
  ): Promise<AccountWithBalanceView[]> {
    const ids = accounts.flatMap((a) =>
      a.ledgerAccount ? [a.ledgerAccount.id] : [],
    );
    const balances = await this.ledgerBalances.balances(userId, ids);
    return accounts.map(({ ledgerAccount, ...a }) => ({
      ...toView(a),
      balance: (
        (ledgerAccount && balances.get(ledgerAccount.id)) ??
        0n
      ).toString(),
    }));
  }

  /**
   * Updates permitted metadata. The account's ledger account follows its
   * name and active flag, so an inactive account cannot receive postings.
   */
  async update(
    userId: string,
    accountId: string,
    input: UpdateAccountDto,
  ): Promise<AccountView> {
    const data = { name: input.name, isActive: input.isActive };
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.account.updateMany({
        where: { id: accountId, userId },
        data,
      });
      if (count !== 1) throw notFound();
      await tx.ledgerAccount.updateMany({
        where: { financialAccountId: accountId, userId },
        data,
      });
      return toView(
        await tx.account.findUniqueOrThrow({ where: { id: accountId } }),
      );
    });
  }
}

function notFound() {
  return new AppException(
    ErrorCode.RESOURCE_NOT_FOUND,
    'We could not find that record.',
    HttpStatus.NOT_FOUND,
  );
}

function assertSupportedCurrency(currency: string) {
  if (!isSupportedCurrency(currency)) {
    throw new AppException(
      ErrorCode.INVALID_CURRENCY,
      'That currency is not supported yet.',
      HttpStatus.BAD_REQUEST,
      [{ field: 'currency', message: 'Supported currencies: GHS.' }],
    );
  }
}

function toTransactionView(
  t: Prisma.TransactionGetPayload<object>,
): AccountTransactionView {
  return {
    id: t.id,
    type: t.type,
    status: t.status,
    source: t.source,
    amount: t.amount.toString(),
    currency: t.currency,
    description: t.description,
    categoryId: t.categoryId,
    transferGroupId: t.transferGroupId,
    transactionDate: t.transactionDate,
    createdAt: t.createdAt,
  };
}

export function toView(a: AccountRow): AccountView {
  return {
    id: a.id,
    name: a.name,
    accountType: a.accountType,
    currency: a.currency,
    openingBalance: a.openingBalance.toString(),
    isActive: a.isActive,
  };
}
