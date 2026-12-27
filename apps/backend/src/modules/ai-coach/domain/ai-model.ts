/** A chat message sent to the model. */
export interface AIChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AIRequest {
  /** What the call is for, e.g. "intent" or "explanation" (for logs). */
  purpose: string;
  messages: readonly AIChatMessage[];
  /** Ask for a JSON object (when the model supports it). */
  json?: boolean;
  maxTokens?: number;
}

/** Metadata about a model call, safe to log: no message content. */
export interface AIResponseMetadata {
  purpose: string;
  model: string;
  latencyMs: number;
  promptTokens: number | null;
  completionTokens: number | null;
}

export interface AIResponse {
  content: string;
  metadata: AIResponseMetadata;
}

/**
 * The language model behind the coach (architecture §14.5). Only the
 * provider knows which service it talks to, so models can change without
 * touching the rest of the coach.
 */
export interface AIModelProvider {
  complete(request: AIRequest): Promise<AIResponse>;
}

/** Injection token for the configured AIModelProvider. */
export const AI_MODEL_PROVIDER = Symbol('AI_MODEL_PROVIDER');
