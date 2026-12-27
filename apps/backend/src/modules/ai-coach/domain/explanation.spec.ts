import { describe, expect, it } from 'vitest';
import {
  amountsIn,
  explanationProblems,
  factualAnswer,
} from './explanation.js';

describe('amountsIn', () => {
  it('reads cedi amounts in the usual spellings', () => {
    expect(
      amountsIn('GH₵800, GHS 1,250.50, ₵7.5 and 20 cedis; 3 days, 50%'),
    ).toEqual([80000n, 125050n, 750n, 2000n]);
  });
});

describe('explanationProblems', () => {
  const input = {
    question: 'Can I spend GH₵100?',
    intent: 'AFFORDABILITY_CHECK',
    facts: [
      {
        id: 'F1',
        label: 'Lowest projected balance',
        value: '-GHS 50.00',
        kind: 'PROJECTED' as const,
        amount: -5000n,
      },
    ],
    assumptions: [],
    notes: [],
  };
  const reply = (answer: string, extra = {}) =>
    JSON.stringify({ answer, citedFacts: ['F1'], ...extra });

  it('accepts figures from facts (sign aside) and the question', () => {
    expect(
      explanationProblems(
        reply('Spending GHS 100.00 could take you GHS 50.00 below zero.'),
        input,
      ).ok,
    ).toBe(true);
  });
  it('rejects invented figures, unknown facts, extra fields and non-JSON', () => {
    expect(explanationProblems(reply('You have GHS 400.00.'), input).ok).toBe(
      false,
    );
    expect(
      explanationProblems(
        JSON.stringify({ answer: 'ok', citedFacts: ['F2'] }),
        input,
      ).ok,
    ).toBe(false);
    expect(
      explanationProblems(reply('ok', { action: 'transfer' }), input).ok,
    ).toBe(false);
    expect(explanationProblems('Sure!', input).ok).toBe(false);
  });
  it('the fallback lists only the facts', () => {
    expect(factualAnswer(input).answer).toContain(
      'Lowest projected balance: -GHS 50.00 (projected)',
    );
  });
});
