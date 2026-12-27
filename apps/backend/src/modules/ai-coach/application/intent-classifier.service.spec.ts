import { describe, expect, it, vi } from 'vitest';
import type { AIModelProvider, AIRequest } from '../domain/ai-model.js';
import { IntentClassifierService } from './intent-classifier.service.js';

const meta = {
  purpose: 'intent',
  model: 'fake',
  latencyMs: 1,
  promptTokens: 1,
  completionTokens: 1,
};
/** A fake model that replies with the given texts in turn. */
function fakeModel(...replies: string[]) {
  const requests: AIRequest[] = [];
  const complete = vi.fn((r: AIRequest) => {
    requests.push(structuredClone(r));
    return Promise.resolve({ content: replies.shift() ?? '', metadata: meta });
  });
  const model: AIModelProvider = { complete };
  return { model, requests, complete };
}
const context = { today: '2026-12-27', currency: 'GHS' };

describe('IntentClassifierService (8.2.3)', () => {
  it('classifies a question with today and the currency in the prompt', async () => {
    const { model, requests } = fakeModel(
      '{"intent":"AFFORDABILITY_CHECK","entities":{"amount":"800","date":"2027-01-02","description":"phone"}}',
    );
    const r = await new IntentClassifierService(model).classify(
      'Can I buy a GH₵800 phone this weekend?',
      context,
    );
    expect(r.classification).toMatchObject({
      intent: 'AFFORDABILITY_CHECK',
      entities: { amount: '800' },
    });
    expect(r.calls).toHaveLength(1);
    expect(requests[0]).toMatchObject({ purpose: 'intent', json: true });
    expect(requests[0].messages[0].content).toContain('Today is 2026-12-27');
    expect(requests[0].messages[1]).toEqual({
      role: 'user',
      content: 'Can I buy a GH₵800 phone this weekend?',
    });
  });
});

describe('controlled retry (8.2.4)', () => {
  it('retries once, naming the problems, then succeeds', async () => {
    const { model, requests } = fakeModel(
      'Sure! It is affordable.',
      '{"intent":"FINANCIAL_SUMMARY"}',
    );
    const r = await new IntentClassifierService(model).classify(
      'How am I doing?',
      context,
    );
    expect(r.classification.intent).toBe('FINANCIAL_SUMMARY');
    expect(r.calls).toHaveLength(2);
    expect(requests[1].messages.at(-1)!.content).toContain(
      'The response was not valid JSON.',
    );
  });

  it('rejects after a second invalid reply', async () => {
    const { model, complete } = fakeModel(
      'nope',
      '{"intent":"FINANCIAL_SUMMARY","entities":{"amount":"1.234"}}',
    );
    await expect(
      new IntentClassifierService(model).classify('?', context),
    ).rejects.toMatchObject({ status: 502 });
    expect(complete).toHaveBeenCalledTimes(2);
  });
});

describe('conversation context (8.5)', () => {
  it('includes earlier turns, marked as unverified, before the question', async () => {
    const { model, requests } = fakeModel(
      '{"intent":"AFFORDABILITY_CHECK","entities":{"amount":"500"}}',
    );
    await new IntentClassifierService(model).classify(
      'What about 500?',
      context,
      [
        { role: 'user', content: 'Can I buy an GH₵800 phone?' },
        { role: 'assistant', content: 'Possible with caution.' },
      ],
    );
    const m = requests[0].messages;
    expect(m.map((x) => x.role)).toEqual([
      'system',
      'system',
      'user',
      'assistant',
      'user',
    ]);
    expect(m[1].content).toContain('not verified records');
  });
});
