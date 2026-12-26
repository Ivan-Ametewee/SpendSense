import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import { isSupportedCurrency } from '../../common/money/currencies.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { ChartOfAccountsService } from '../accounting/application/services/chart-of-accounts.service.js';
import type { CreateAccountDto } from './dto/create-account.dto.js';
import type { ListAccountsQuery } from './dto/list-accounts.query.js';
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

type AccountRow = Prisma.AccountGetPayload<object>;

@Injectable()
export class AccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chart: ChartOfAccountsService,
  ) {}

  /** Creates a financial account together with its ledger account. */
  async create(userId: string, input: CreateAccountDto): Promise<AccountView> {
    assertSupportedCurrency(input.currency);
    try {
      const account = await this.prisma.$transaction(async (tx) => {
        const created = await tx.account.create({
          data: {
            userId,
            name: input.name,
            accountType: input.accountType,
            currency: input.currency,
          },
        });
        await this.chart.createFinancialAccountLedger(created, tx);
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

  /** The user's accounts, oldest first, optionally filtered. */
  async list(userId: string, query: ListAccountsQuery): Promise<AccountView[]> {
    const accounts = await this.prisma.account.findMany({
      where: {
        userId,
        isActive: query.active,
        accountType: query.accountType,
        currency: query.currency,
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return accounts.map(toView);
  }

  /** One of the user's accounts; another user's account is a 404. */
  async get(userId: string, accountId: string): Promise<AccountView> {
    const account = await this.prisma.account.findFirst({
      where: { id: accountId, userId },
    });
    if (!account) throw notFound();
    return toView(account);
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
