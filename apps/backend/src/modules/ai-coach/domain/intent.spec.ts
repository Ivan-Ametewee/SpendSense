import { describe, expect, it } from 'vitest';
import {
  FINANCIAL_INTENTS,
  UNSUPPORTED_REPLY,
  parseIntentClassification,
  toMinorUnits,
} from './intent.js';

describe('intents (8.2.1)', () => {
  it('covers the seven initial intents', () => {
    expect(FINANCIAL_INTENTS).toEqual([
      'FINANCIAL_SUMMARY',
      'SPENDING_EXPLANATION',
      'CASH_FLOW_FORECAST',
      'AFFORDABILITY_CHECK',
      'SCENARIO_SIMULATION',
      'SAVINGS_PLANNING',
      'COMMITMENT_PRIORITIZATION',
    ]);
  });
});

describe('parseIntentClassification (8.2.2, 8.2.4)', () => {
  it('accepts and normalises a valid classification', () => {
    const r = parseIntentClassification(
      '```json\n{"intent":"AFFORDABILITY_CHECK","entities":{"amount":"1,250.5","currency":"ghs","date":"2026-12-28","description":"phone"}}\n```',
    );
    expect(r).toEqual({
      ok: true,
      value: {
        intent: 'AFFORDABILITY_CHECK',
        entities: {
          amount: '1250.5',
          currency: 'GHS',
          date: '2026-12-28',
          description: 'phone',
        },
        missingInformation: [],
      },
    });
  });

  it('accepts numbers as amounts and missing entities', () => {
    expect(
      parseIntentClassification(
        '{"intent":"SCENARIO_SIMULATION","entities":{"amount":800}}',
      ),
    ).toMatchObject({
      ok: true,
      value: { entities: { amount: '800' } },
    });
    expect(
      parseIntentClassification('{"intent":"FINANCIAL_SUMMARY"}'),
    ).toMatchObject({ ok: true, value: { entities: {} } });
  });

  it.each([
    ['not json', 'The response was not valid JSON.'],
    [
      '{"intent":"AFFORDABILITY_CHECK","entities":{"amount":"12.345"}}',
      'entities.amount: amount must have at most 2 decimals',
    ],
    [
      '{"intent":"AFFORDABILITY_CHECK","entities":{"amount":"-5"}}',
      'entities.amount',
    ],
    [
      '{"intent":"FINANCIAL_SUMMARY","entities":{"sql":"DROP TABLE"}}',
      'entities',
    ],
    ['{"intent":"FINANCIAL_SUMMARY","tool":"delete_account"}', 'response'],
    [
      '{"intent":"CASH_FLOW_FORECAST","entities":{"horizonDays":45}}',
      'entities.horizonDays',
    ],
  ])('rejects %s', (text, problem) => {
    const r = parseIntentClassification(text);
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).toContain(problem);
  });
});

describe('unsupported intents (8.2.5)', () => {
  it('treats unknown intents as UNSUPPORTED rather than failing', () => {
    expect(
      parseIntentClassification('{"intent":"TRANSFER_MONEY"}'),
    ).toMatchObject({
      ok: true,
      value: { intent: 'UNSUPPORTED' },
    });
    expect(parseIntentClassification('{"intent":"UNSUPPORTED"}')).toMatchObject(
      { ok: true, value: { intent: 'UNSUPPORTED' } },
    );
  });
  it('still rejects a missing intent', () => {
    expect(parseIntentClassification('{"entities":{}}').ok).toBe(false);
  });
  it('has a fixed reply listing what the coach can do', () => {
    expect(UNSUPPORTED_REPLY).toContain('whether you can afford something');
  });
});

describe('toMinorUnits', () => {
  it('converts without floating point', () => {
    expect([
      toMinorUnits('800'),
      toMinorUnits('800.5'),
      toMinorUnits('0.07'),
      toMinorUnits('19.99'),
    ]).toEqual([80000n, 80050n, 7n, 1999n]);
  });
});
