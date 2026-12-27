import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aiConfig } from './ai.config.js';
import { OpenRouterProvider } from './openrouter.provider.js';

const config = {
  apiKey: 'test-key',
  model: 'test/model',
  timeoutMs: 50,
  baseUrl: 'https://example.test/v1',
};
const request = {
  purpose: 'intent',
  messages: [
    { role: 'user' as const, content: 'My MoMo balance is GHS 1,234.56' },
  ],
  json: true,
};
const ok = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200 });
const completion = {
  model: 'test/model-2026',
  choices: [{ message: { content: '{"intent":"FINANCIAL_SUMMARY"}' } }],
  usage: { prompt_tokens: 12, completion_tokens: 5 },
};

afterEach(() => vi.restoreAllMocks());

describe('aiConfig (8.1.3)', () => {
  it('reads the environment, treating blanks as missing', () => {
    const env: Record<string, string> = {
      OPENROUTER_API_KEY: ' ',
      OPENROUTER_MODEL: 'a/b',
      OPENROUTER_TIMEOUT_MS: '1000',
    };
    expect(aiConfig({ get: <T>(k: string) => env[k] as T })).toEqual({
      apiKey: null,
      model: 'a/b',
      timeoutMs: 1000,
      baseUrl: 'https://openrouter.ai/api/v1',
    });
  });
});

describe('OpenRouterProvider (8.1.2)', () => {
  it('sends the chat request and returns content with metadata', async () => {
    const fetchFn = vi.fn().mockResolvedValue(ok(completion));
    let t = 1000;
    const provider = new OpenRouterProvider(config, fetchFn, () => (t += 40));
    const res = await provider.complete(request);
    expect(res).toEqual({
      content: '{"intent":"FINANCIAL_SUMMARY"}',
      metadata: {
        purpose: 'intent',
        model: 'test/model-2026',
        latencyMs: 40,
        promptTokens: 12,
        completionTokens: 5,
      },
    });
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://example.test/v1/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer test-key');
    expect(JSON.parse(init.body)).toEqual({
      model: 'test/model',
      messages: request.messages,
      response_format: { type: 'json_object' },
    });
  });

  it('is unavailable when not configured, without calling out', async () => {
    const fetchFn = vi.fn();
    await expect(
      new OpenRouterProvider({ ...config, apiKey: null }, fetchFn).complete(
        request,
      ),
    ).rejects.toMatchObject({
      status: 503,
    });
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe('timeouts and errors (8.1.4-8.1.5)', () => {
  const failsWith = (fetchFn: typeof fetch) =>
    new OpenRouterProvider(config, fetchFn).complete(request).then(
      () => {
        throw new Error('expected a failure');
      },
      (e: { getStatus(): number }) => ({ status: e.getStatus() }),
    );

  it('times out a slow provider', async () => {
    const slow: typeof fetch = (_u, init) =>
      new Promise((_r, reject) =>
        init!.signal!.addEventListener('abort', () =>
          reject(new Error('aborted')),
        ),
      );
    expect(await failsWith(slow)).toMatchObject({ status: 503 });
  });
  it('maps network errors, 429 and 5xx to unavailable', async () => {
    expect(
      await failsWith(() => Promise.reject(new Error('ECONNRESET'))),
    ).toMatchObject({ status: 503 });
    expect(
      await failsWith(() =>
        Promise.resolve(new Response('busy', { status: 429 })),
      ),
    ).toMatchObject({ status: 503 });
    expect(
      await failsWith(() => Promise.resolve(new Response('', { status: 500 }))),
    ).toMatchObject({ status: 503 });
  });
  it('maps malformed or empty bodies to invalid response', async () => {
    expect(
      await failsWith(() =>
        Promise.resolve(new Response('not json', { status: 200 })),
      ),
    ).toMatchObject({ status: 502 });
    expect(
      await failsWith(() => Promise.resolve(ok({ choices: [] }))),
    ).toMatchObject({ status: 502 });
  });
});

describe('logging (8.1.6)', () => {
  it('logs metadata only, never message content', async () => {
    const log = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    const warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    await new OpenRouterProvider(
      config,
      vi.fn().mockResolvedValue(ok(completion)),
    ).complete(request);
    await new OpenRouterProvider(config, () =>
      Promise.resolve(new Response('', { status: 500 })),
    )
      .complete(request)
      .catch(() => undefined);
    const logged = JSON.stringify([...log.mock.calls, ...warn.mock.calls]);
    expect(logged).toContain('"purpose":"intent"');
    expect(logged).toContain('HTTP_500');
    expect(logged).not.toContain('1,234.56');
    expect(logged).not.toContain('FINANCIAL_SUMMARY');
    expect(logged).not.toContain('test-key');
  });
});
