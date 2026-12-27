import { Module } from '@nestjs/common';
import { ForecastingModule } from '../forecasting/forecasting.module.js';
import { ScenarioSimulationService } from './scenario-simulation.service.js';
import { ScenariosController } from './scenarios.controller.js';
import { ScenariosService } from './scenarios.service.js';

/**
 * Financial time travel (Phase 6): hypothetical scenarios simulated on a
 * snapshot, kept apart from real records (architecture §11.5).
 */
@Module({
  imports: [ForecastingModule],
  controllers: [ScenariosController],
  providers: [ScenariosService, ScenarioSimulationService],
  exports: [ScenarioSimulationService],
})
export class ScenariosModule {}
