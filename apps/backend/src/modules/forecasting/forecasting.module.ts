import { Module } from '@nestjs/common';
import { AccountingModule } from '../accounting/accounting.module.js';
import { CommitmentsModule } from '../commitments/commitments.module.js';
import { OverviewModule } from '../overview/overview.module.js';
import { ForecastController } from './forecast.controller.js';
import { ForecastService } from './forecast.service.js';
import { SnapshotService } from './snapshot.service.js';

/**
 * Deterministic cash-flow forecasting (Phase 5): projections from actual
 * ledger balances and explicitly identified future events, never from AI.
 */
@Module({
  imports: [AccountingModule, CommitmentsModule, OverviewModule],
  controllers: [ForecastController],
  providers: [SnapshotService, ForecastService],
  exports: [SnapshotService, ForecastService],
})
export class ForecastingModule {}
