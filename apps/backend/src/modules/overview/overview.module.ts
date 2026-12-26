import { Module } from '@nestjs/common';
import { AccountingModule } from '../accounting/accounting.module.js';
import { FinancialSummaryService } from './financial-summary.service.js';

/** The user's financial position (spec §15). */
@Module({
  imports: [AccountingModule],
  providers: [FinancialSummaryService],
  exports: [FinancialSummaryService],
})
export class OverviewModule {}
