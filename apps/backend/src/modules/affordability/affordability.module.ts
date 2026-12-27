import { Module } from '@nestjs/common';
import { ForecastingModule } from '../forecasting/forecasting.module.js';
import { AffordabilityService } from './affordability.service.js';

/** Purchase affordability assessments (Phase 7.1, spec §18). */
@Module({
  imports: [ForecastingModule],
  providers: [AffordabilityService],
  exports: [AffordabilityService],
})
export class AffordabilityModule {}
