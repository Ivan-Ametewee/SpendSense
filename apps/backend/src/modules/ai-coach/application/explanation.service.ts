import { Inject, Injectable } from '@nestjs/common';
import {
  AI_MODEL_PROVIDER,
  type AIChatMessage,
  type AIModelProvider,
  type AIResponseMetadata,
} from '../domain/ai-model.js';
import {
  explanationProblems,
  factualAnswer,
  type ExplanationInput,
  type ExplanationResponse,
} from '../domain/explanation.js';
import { explanationPrompt } from './prompts/explanation.prompt.js';

export interface Explanation {
  response: ExplanationResponse;
  /** True when the model's answers were unusable and the facts were used. */
  fallback: boolean;
  calls: AIResponseMetadata[];
}

/**
 * Financial explanation generation (Tasks 8.4.4-8.4.6). The answer is
 * checked against the facts; an answer with figures that were not
 * supplied gets one retry naming them, then the plain facts are shown
 * instead. The model's text never changes a figure.
 */
@Injectable()
export class ExplanationService {
  constructor(
    @Inject(AI_MODEL_PROVIDER) private readonly model: AIModelProvider,
  ) {}

  async explain(input: ExplanationInput): Promise<Explanation> {
    const messages: AIChatMessage[] = [
      { role: 'system', content: explanationPrompt(input) },
      { role: 'user', content: input.question },
    ];
    const calls: AIResponseMetadata[] = [];
    for (let attempt = 1; attempt <= 2; attempt++) {
      const response = await this.model.complete({
        purpose: 'explanation',
        messages,
        json: true,
        maxTokens: 700,
      });
      calls.push(response.metadata);
      const checked = explanationProblems(response.content, input);
      if (checked.ok)
        return { response: checked.value, fallback: false, calls };
      messages.push(
        { role: 'assistant', content: response.content },
        {
          role: 'user',
          content: `That reply could not be shown: ${checked.problems.join('; ')}. Use only the facts given and reply again with only the JSON object.`,
        },
      );
    }
    return { response: factualAnswer(input), fallback: true, calls };
  }
}
