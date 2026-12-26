import { Module } from '@nestjs/common';
import { ChartOfAccountsService } from './application/services/chart-of-accounts.service.js';
import { JournalService } from './application/services/journal.service.js';
import { LedgerBalanceService } from './application/services/ledger-balance.service.js';
import { LedgerAccountsService } from './application/services/ledger-accounts.service.js';
import { LedgerAccountsController } from './presentation/controllers/ledger-accounts.controller.js';

/**
 * Double-entry accounting engine (architecture.md §8). Other modules use
 * its exported application services; they never write journal tables
 * directly.
 */
@Module({
  controllers: [LedgerAccountsController],
  providers: [
    ChartOfAccountsService,
    LedgerAccountsService,
    JournalService,
    LedgerBalanceService,
  ],
  exports: [ChartOfAccountsService, JournalService, LedgerBalanceService],
})
export class AccountingModule {}
