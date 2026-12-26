import { Module } from '@nestjs/common';
import { OverviewModule } from '../overview/overview.module.js';

/**
 * Deterministic cash-flow forecasting (Phase 5): projections from actual
 * ledger balances and explicitly identified future events, never from AI.
 */
@Module({
  imports: [OverviewModule],
})
export class ForecastingModule {}
