import { Module } from '@nestjs/common';
import { ChartOfAccountsService } from './application/services/chart-of-accounts.service.js';

/**
 * Double-entry accounting engine (architecture.md §8). Other modules use
 * its exported application services; they never write journal tables
 * directly.
 */
@Module({
  providers: [ChartOfAccountsService],
  exports: [ChartOfAccountsService],
})
export class AccountingModule {}
