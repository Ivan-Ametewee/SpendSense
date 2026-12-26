import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';

export interface LedgerAccountView {
  id: string;
  code: string;
  name: string;
  accountType: string;
  normalBalance: string;
  currency: string;
  isSystem: boolean;
  isActive: boolean;
  financialAccountId: string | null;
}

@Injectable()
export class LedgerAccountsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The user's chart of accounts, ordered by code. */
  list(userId: string): Promise<LedgerAccountView[]> {
    return this.prisma.ledgerAccount.findMany({
      where: { userId },
      orderBy: { code: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        accountType: true,
        normalBalance: true,
        currency: true,
        isSystem: true,
        isActive: true,
        financialAccountId: true,
      },
    });
  }
}
