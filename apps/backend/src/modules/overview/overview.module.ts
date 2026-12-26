import { Module } from '@nestjs/common';
import { AccountingModule } from '../accounting/accounting.module.js';
import { CommitmentsModule } from '../commitments/commitments.module.js';
import { FinancialOverviewService } from './financial-overview.service.js';
import { FinancialSummaryService } from './financial-summary.service.js';
import { SpendingAnalysisService } from './spending-analysis.service.js';

/** The user's financial position (spec §15). */
@Module({
  imports: [AccountingModule, CommitmentsModule],
  providers: [
    FinancialSummaryService,
    SpendingAnalysisService,
    FinancialOverviewService,
  ],
  exports: [FinancialSummaryService, SpendingAnalysisService],
})
export class OverviewModule {}
