import { Module } from '@nestjs/common';
import { ForecastingModule } from '../forecasting/forecasting.module.js';
import { OverviewModule } from '../overview/overview.module.js';
import { ResilienceController } from './resilience.controller.js';
import { ResilienceService } from './resilience.service.js';

/** Financial resilience indicators (Phase 7.2, spec §19). */
@Module({
  imports: [ForecastingModule, OverviewModule],
  controllers: [ResilienceController],
  providers: [ResilienceService],
  exports: [ResilienceService],
})
export class ResilienceModule {}
