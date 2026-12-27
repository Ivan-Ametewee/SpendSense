import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IntentClassifierService } from './application/intent-classifier.service.js';
import { AI_MODEL_PROVIDER } from './domain/ai-model.js';
import { aiConfig } from './infrastructure/ai.config.js';
import { OpenRouterProvider } from './infrastructure/openrouter.provider.js';

/**
 * The AI financial coach (Phase 8). The model interprets questions and
 * explains results; every figure comes from the deterministic services.
 */
@Module({
  providers: [
    {
      provide: AI_MODEL_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new OpenRouterProvider(aiConfig(config)),
    },
    IntentClassifierService,
  ],
  exports: [AI_MODEL_PROVIDER, IntentClassifierService],
})
export class AiCoachModule {}
