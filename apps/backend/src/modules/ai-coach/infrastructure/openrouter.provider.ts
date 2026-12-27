import { HttpStatus, Logger } from '@nestjs/common';
import { AppException } from '../../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../../common/exceptions/error-codes.js';
import type {
  AIModelProvider,
  AIRequest,
  AIResponse,
  AIResponseMetadata,
} from '../domain/ai-model.js';
import type { AIConfig } from './ai.config.js';

type Fetch = typeof fetch;

const unavailable = (message: string) =>
  new AppException(
    ErrorCode.AI_PROVIDER_UNAVAILABLE,
    message,
    HttpStatus.SERVICE_UNAVAILABLE,
  );
const invalid = () =>
  new AppException(
    ErrorCode.AI_RESPONSE_INVALID,
    'The coach gave a response we could not use. Please try again.',
    HttpStatus.BAD_GATEWAY,
  );

interface CompletionBody {
  model?: unknown;
  choices?: { message?: { content?: unknown } }[];
  usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
}

/**
 * OpenRouter chat completions (Tasks 8.1.2, 8.1.4-8.1.6). Calls time out,
 * failures become AppExceptions (never crashes), and only metadata (no
 * message content, so no financial details) is logged.
 */
export class OpenRouterProvider implements AIModelProvider {
  private readonly logger = new Logger(OpenRouterProvider.name);

  constructor(
    private readonly config: AIConfig,
    private readonly fetchFn: Fetch = fetch,
    private readonly clock: () => number = Date.now,
  ) {}

  async complete(request: AIRequest): Promise<AIResponse> {
    const { apiKey, model } = this.config;
    if (!apiKey || !model) {
      throw unavailable('The financial coach is not set up yet.');
    }
    const started = this.clock();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    let response: Response;
    try {
      response = await this.fetchFn(`${this.config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'X-Title': 'SpendSense',
        },
        body: JSON.stringify({
          model,
          messages: request.messages,
          ...(request.json ? { response_format: { type: 'json_object' } } : {}),
          ...(request.maxTokens ? { max_tokens: request.maxTokens } : {}),
        }),
        signal: controller.signal,
      });
    } catch {
      const timedOut = controller.signal.aborted;
      this.log(request, model, started, timedOut ? 'TIMEOUT' : 'NETWORK_ERROR');
      throw unavailable(
        timedOut
          ? 'The coach took too long to respond. Please try again.'
          : 'The coach is unavailable right now. Please try again later.',
      );
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      this.log(request, model, started, `HTTP_${response.status}`);
      throw unavailable(
        response.status === 429
          ? 'The coach is busy right now. Please try again in a moment.'
          : 'The coach is unavailable right now. Please try again later.',
      );
    }
    let body: CompletionBody;
    try {
      body = (await response.json()) as CompletionBody;
    } catch {
      this.log(request, model, started, 'INVALID_BODY');
      throw invalid();
    }
    const content = body.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.trim() === '') {
      this.log(request, model, started, 'EMPTY_RESPONSE');
      throw invalid();
    }
    const metadata: AIResponseMetadata = {
      purpose: request.purpose,
      model: typeof body.model === 'string' ? body.model : model,
      latencyMs: this.clock() - started,
      promptTokens: count(body.usage?.prompt_tokens),
      completionTokens: count(body.usage?.completion_tokens),
    };
    this.logger.log({ event: 'ai_completion', status: 'OK', ...metadata });
    return { content, metadata };
  }

  /** Logs a failed call: purpose, model, timing and outcome only. */
  private log(
    request: AIRequest,
    model: string,
    started: number,
    status: string,
  ) {
    this.logger.warn({
      event: 'ai_completion',
      status,
      purpose: request.purpose,
      model,
      latencyMs: this.clock() - started,
    });
  }
}

const count = (v: unknown) =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null;
