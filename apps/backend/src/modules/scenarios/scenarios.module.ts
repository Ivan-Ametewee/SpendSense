import { Module } from '@nestjs/common';
import { ForecastingModule } from '../forecasting/forecasting.module.js';

/**
 * Financial time travel (Phase 6): hypothetical scenarios simulated on a
 * snapshot, kept apart from real records (architecture §11.5).
 */
@Module({
  imports: [ForecastingModule],
})
export class ScenariosModule {}
