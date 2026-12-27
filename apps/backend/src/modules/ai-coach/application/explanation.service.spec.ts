import { describe, expect, it, vi } from 'vitest';
import type { AIModelProvider, AIRequest } from '../domain/ai-model.js';
import { buildExplanationContext } from './context-builder.js';
import { ExplanationService } from './explanation.service.js';

const meta = {
  purpose: 'explanation',
  model: 'fake',
  latencyMs: 1,
  promptTokens: 1,
  completionTokens: 1,
};
function fakeModel(...replies: object[]) {
  const requests: AIRequest[] = [];
  const complete = vi.fn((r: AIRequest) => {
    requests.push(structuredClone(r));
    return Promise.resolve({
      content: JSON.stringify(replies.shift() ?? {}),
      metadata: meta,
    });
  });
  return { model: { complete } as AIModelProvider, requests, complete };
}

/** The affordability result for "Can I buy an GH₵800 phone?". */
const context = buildExplanationContext(
  'Can I buy a GH₵800 phone?',
  'AFFORDABILITY_CHECK',
  [
    {
      status: 'OK',
      tool: 'assess_affordability',
      input: {},
      output: {
        status: 'POSSIBLE_WITH_CAUTION',
        currency: 'GHS',
        purchaseAmount: '80000',
        currentAvailableFunds: '250000',
        projectedPostPurchaseBalance: '170000',
        lowestProjectedBalance: '70000',
        safetyBuffer: '0',
        nextCriticalObligation: {
          name: 'Monthly Rent',
          amount: '100000',
          dueDate: '2027-01-09',
        },
        explanations: [
          'The purchase uses more than half of the money you could spend while keeping your safety buffer.',
        ],
      },
    },
  ],
);

describe('context preparation (8.4.1-8.4.2)', () => {
  it('labels facts by kind with formatted money', () => {
    expect(context.facts.map((f) => [f.id, f.label, f.value, f.kind])).toEqual([
      ['F1', 'Affordability outcome', 'POSSIBLE_WITH_CAUTION', 'PROJECTED'],
      ['F2', 'Purchase amount', 'GHS 800.00', 'HYPOTHETICAL'],
      ['F3', 'Balance today', 'GHS 2500.00', 'RECORDED'],
      ['F4', 'Balance right after the purchase', 'GHS 1700.00', 'PROJECTED'],
      [
        'F5',
        'Lowest projected balance after the purchase',
        'GHS 700.00',
        'PROJECTED',
      ],
      ['F6', 'Safety buffer', 'GHS 0.00', 'RECORDED'],
      [
        'F7',
        'Next bill: Monthly Rent due 2027-01-09',
        'GHS 1000.00',
        'RECORDED',
      ],
    ]);
    expect(context.notes).toHaveLength(1);
  });

  it('turns failed tools into notes, not facts', () => {
    const c = buildExplanationContext('?', 'AFFORDABILITY_CHECK', [
      {
        status: 'ERROR',
        tool: 'assess_affordability',
        code: 'VALIDATION_ERROR',
        message: 'purchaseDate must be ...',
      },
    ]);
    expect(c.facts).toEqual([]);
    expect(c.notes[0]).toContain('could not run: purchaseDate must be');
  });
});

describe('ExplanationService (8.4.4-8.4.7)', () => {
  const good = {
    answer:
      'You can likely buy the phone, but with caution. After paying GHS 800.00 your balance is projected to dip to GHS 700.00 when Monthly Rent (GHS 1,000.00) is due. These are projections, not certainties.',
    citedFacts: ['F1', 'F2', 'F5', 'F7'],
    followUpQuestions: ['What if I wait until after payday?'],
  };

  it('returns an answer that uses only supplied figures, with the facts in the prompt', async () => {
    const { model, requests } = fakeModel(good);
    const r = await new ExplanationService(model).explain(context);
    expect(r).toMatchObject({ response: good, fallback: false });
    expect(requests[0].messages[0].content).toContain(
      'F5 [PROJECTED] Lowest projected balance after the purchase: GHS 700.00',
    );
  });

  it('retries an answer with an invented balance, naming it', async () => {
    const invented = {
      ...good,
      answer: 'Your balance is GHS 3,100.00, so the phone is fine.',
    };
    const { model, requests } = fakeModel(invented, good);
    const r = await new ExplanationService(model).explain(context);
    expect(r.fallback).toBe(false);
    expect(requests[1].messages.at(-1)!.content).toContain(
      '310000 minor units',
    );
  });

  it('falls back to the plain facts after two unsupported answers', async () => {
    const invented = { ...good, answer: 'You will have GHS 9,999.00 left.' };
    const { model, complete } = fakeModel(invented, {
      ...good,
      citedFacts: ['F99'],
    });
    const r = await new ExplanationService(model).explain(context);
    expect(complete).toHaveBeenCalledTimes(2);
    expect(r.fallback).toBe(true);
    expect(r.response.answer).toContain(
      'Lowest projected balance after the purchase: GHS 700.00 (projected)',
    );
    expect(r.response.answer).not.toContain('9,999');
  });

  it('accepts amounts the user wrote in the question', async () => {
    const { model } = fakeModel({
      ...good,
      answer: 'Buying it for 800 cedis is possible with caution.',
    });
    expect(
      (await new ExplanationService(model).explain(context)).fallback,
    ).toBe(false);
  });
});
