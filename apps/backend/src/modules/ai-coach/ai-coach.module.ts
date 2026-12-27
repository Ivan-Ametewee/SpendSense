import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AffordabilityModule } from '../affordability/affordability.module.js';
import { AffordabilityService } from '../affordability/affordability.service.js';
import { ForecastService } from '../forecasting/forecast.service.js';
import { ForecastingModule } from '../forecasting/forecasting.module.js';
import { FinancialOverviewService } from '../overview/financial-overview.service.js';
import { OverviewModule } from '../overview/overview.module.js';
import { ScenarioSimulationService } from '../scenarios/scenario-simulation.service.js';
import { ScenariosModule } from '../scenarios/scenarios.module.js';
import { AiCoachController } from './ai-coach.controller.js';
import { ChatOrchestratorService } from './application/chat-orchestrator.service.js';
import { ConversationsService } from './application/conversations.service.js';
import { ExplanationService } from './application/explanation.service.js';
import { IntentClassifierService } from './application/intent-classifier.service.js';
import {
  affordabilityTool,
  cashFlowForecastTool,
  financialOverviewTool,
  scenarioSimulationTool,
  spendingAnalysisTool,
} from './application/tools/financial-tools.js';
import { ToolExecutorService } from './application/tools/tool-executor.service.js';
import { ToolRegistry } from './application/tools/tool-registry.js';
import { AI_MODEL_PROVIDER } from './domain/ai-model.js';
import { aiConfig } from './infrastructure/ai.config.js';
import { OpenRouterProvider } from './infrastructure/openrouter.provider.js';

/**
 * The AI financial coach (Phase 8). The model interprets questions and
 * explains results; every figure comes from the deterministic services.
 */
@Module({
  imports: [
    OverviewModule,
    ForecastingModule,
    AffordabilityModule,
    ScenariosModule,
  ],
  controllers: [AiCoachController],
  providers: [
    {
      provide: AI_MODEL_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new OpenRouterProvider(aiConfig(config)),
    },
    IntentClassifierService,
    {
      // Tasks 8.3.2-8.3.6: the only operations the coach can trigger.
      provide: ToolRegistry,
      inject: [
        FinancialOverviewService,
        ForecastService,
        AffordabilityService,
        ScenarioSimulationService,
      ],
      useFactory: (
        overview: FinancialOverviewService,
        forecasts: ForecastService,
        affordability: AffordabilityService,
        simulation: ScenarioSimulationService,
      ) =>
        new ToolRegistry([
          financialOverviewTool(overview),
          spendingAnalysisTool(overview),
          cashFlowForecastTool(forecasts),
          affordabilityTool(affordability),
          scenarioSimulationTool(simulation),
        ]),
    },
    ToolExecutorService,
    ExplanationService,
    ConversationsService,
    ChatOrchestratorService,
  ],
  exports: [
    AI_MODEL_PROVIDER,
    IntentClassifierService,
    ToolExecutorService,
    ExplanationService,
  ],
})
export class AiCoachModule {}
