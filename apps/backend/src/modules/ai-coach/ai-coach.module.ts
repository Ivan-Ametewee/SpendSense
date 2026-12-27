import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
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
  ],
  exports: [AI_MODEL_PROVIDER],
})
export class AiCoachModule {}
