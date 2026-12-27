import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { AppException } from '../../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../../common/exceptions/error-codes.js';
import {
  AI_MODEL_PROVIDER,
  type AIChatMessage,
  type AIModelProvider,
  type AIResponseMetadata,
} from '../domain/ai-model.js';
import {
  parseIntentClassification,
  type IntentClassification,
} from '../domain/intent.js';
import { intentPrompt } from './prompts/intent.prompt.js';

export interface ClassifiedQuestion {
  classification: IntentClassification;
  /** One entry per model call (two when a retry was needed). */
  calls: AIResponseMetadata[];
}

/**
 * Structured intent extraction (Tasks 8.2.3-8.2.4). The model's JSON is
 * validated; invalid output gets one controlled retry that names the
 * problems, then is rejected. The result is data only: the model cannot
 * name an operation to run.
 */
@Injectable()
export class IntentClassifierService {
  constructor(
    @Inject(AI_MODEL_PROVIDER) private readonly model: AIModelProvider,
  ) {}

  async classify(
    question: string,
    context: { today: string; currency: string },
    /** Earlier turns, to resolve follow-ups ("what about 500?"). */
    history: readonly AIChatMessage[] = [],
  ): Promise<ClassifiedQuestion> {
    const messages: AIChatMessage[] = [
      { role: 'system', content: intentPrompt(context) },
      ...(history.length > 0
        ? [
            {
              role: 'system' as const,
              content:
                'Earlier messages follow, for context only. Figures in them are not verified records.',
            },
            ...history,
          ]
        : []),
      { role: 'user', content: question },
    ];
    const calls: AIResponseMetadata[] = [];
    for (let attempt = 1; attempt <= 2; attempt++) {
      const response = await this.model.complete({
        purpose: 'intent',
        messages,
        json: true,
        maxTokens: 400,
      });
      calls.push(response.metadata);
      const parsed = parseIntentClassification(response.content);
      if (parsed.ok) return { classification: parsed.value, calls };
      messages.push(
        { role: 'assistant', content: response.content },
        {
          role: 'user',
          content: `That reply could not be used: ${parsed.problems.join('; ')}. Reply again with only the JSON object described.`,
        },
      );
    }
    throw new AppException(
      ErrorCode.AI_RESPONSE_INVALID,
      'The coach could not understand that question. Please try rephrasing it.',
      HttpStatus.BAD_GATEWAY,
    );
  }
}
