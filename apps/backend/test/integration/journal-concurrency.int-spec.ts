import { ConfigService } from '@nestjs/config';
import { AppException } from '../../src/common/exceptions/app.exception.js';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { JournalService } from '../../src/modules/accounting/application/services/journal.service.js';
import { purgeUserLedgerData, setupLedger } from './db-helpers.js';

// Committed data: concurrent posts need separate connections.
const prisma = new PrismaService(new ConfigService(process.env));
const journal = new JournalService(prisma);
let userId: string | undefined;

afterAll(async () => {
  if (userId) await purgeUserLedgerData(prisma, userId);
  await prisma.$disconnect();
});

describe('Concurrent journal posting', () => {
  it('posts exactly once when two requests race', async () => {
    const l = await setupLedger(prisma as never);
    userId = l.user.id;
    const draft = await journal.createDraft(l.user.id, l.transaction.id, {
      entryDate: new Date(),
      currency: 'GHS',
      lines: [
        {
          ledgerAccountId: l.expenses.id,
          debitAmount: '1000',
          currency: 'GHS',
        },
        { ledgerAccountId: l.cash.id, creditAmount: '1000', currency: 'GHS' },
      ],
    });

    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => journal.post(l.user.id, draft.id)),
    );
    const ok = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );
    expect(ok).toHaveLength(1);
    for (const f of failed) {
      expect(f.reason).toBeInstanceOf(AppException);
      expect((f.reason as AppException).code).toBe(
        'TRANSACTION_ALREADY_POSTED',
      );
    }
    const lines = await prisma.journalLine.count({
      where: { journalEntryId: draft.id },
    });
    expect(lines).toBe(2);
  });
});
