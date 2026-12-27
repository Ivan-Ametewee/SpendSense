import type { ConfigService } from '@nestjs/config';

export interface AIConfig {
  apiKey: string | null;
  model: string | null;
  timeoutMs: number;
  baseUrl: string;
}

export const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';

/**
 * AI provider configuration (Task 8.1.3) from the validated environment:
 * OPENROUTER_API_KEY, OPENROUTER_MODEL, OPENROUTER_TIMEOUT_MS. The key is
 * backend-only; without key and model the coach reports it is unavailable.
 */
export function aiConfig(config: Pick<ConfigService, 'get'>): AIConfig {
  const text = (name: string) => {
    const v = config.get<string>(name);
    return v && v.trim() !== '' ? v.trim() : null;
  };
  return {
    apiKey: text('OPENROUTER_API_KEY'),
    model: text('OPENROUTER_MODEL'),
    timeoutMs: Number(config.get('OPENROUTER_TIMEOUT_MS') ?? 30000),
    baseUrl: OPENROUTER_BASE_URL,
  };
}
