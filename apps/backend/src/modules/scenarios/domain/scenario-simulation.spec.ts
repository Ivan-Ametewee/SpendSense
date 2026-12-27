import { describe, expect, it } from 'vitest';
import { DEFAULT_ASSUMPTIONS } from '../../forecasting/domain/forecast-assumptions.js';
import type {
  ForecastEvent,
  ForecastInput,
} from '../../forecasting/domain/forecast-input.js';
import {
  compareWithBaseline,
  scenarioAssumptions,
  simulate,
} from './scenario-simulation.js';

const D = (d: string) => new Date(`${d}T00:00:00Z`);
const event = (over: Partial<ForecastEvent>): ForecastEvent => ({
  type: 'COMMITMENT',
  direction: 'OUTFLOW',
  amount: 100_000n,
  currency: 'GHS',
  date: D('2027-01-05'),
  status: 'EXPECTED',
  confidence: null,
  sourceId: 'rent-occ',
  description: '',
  ...over,
});
// 120000 today, rent 100000 on the 5th, salary 300000 (HIGH) on the 25th.
const input: ForecastInput = {
  currency: 'GHS',
  startDate: D('2027-01-01'),
  horizonDays: 30,
  openingBalance: 120_000n,
  events: [
    event({}),
    event({
      type: 'EXPECTED_INCOME',
      direction: 'INFLOW',
      amount: 300_000n,
      date: D('2027-01-25'),
      confidence: 'HIGH',
      sourceId: 'salary',
    }),
  ],
};
const ctx = { occurrenceCommitment: new Map<string, string>() };
const phone = {
  type: 'ONE_TIME_EXPENSE' as const,
  amount: 80_000n,
  currency: 'GHS',
  eventDate: D('2027-01-02'),
};

describe('scenario simulation (6.2.6–6.2.8)', () => {
  it('architecture §11: a GH₵800 phone lowers the minimum by GH₵800 and breaks rent', () => {
    const { baseline, scenario } = simulate(
      input,
      [phone],
      ctx,
      DEFAULT_ASSUMPTIONS,
    );
    expect(baseline.lowestProjectedBalance).toBe(20_000n);
    expect(scenario.lowestProjectedBalance).toBe(-60_000n);
    expect(compareWithBaseline(baseline, scenario, 0n)).toEqual({
      baselineMinimumBalance: 20_000n,
      scenarioMinimumBalance: -60_000n,
      difference: -80_000n,
      safetyBufferBreached: true,
      baselineRiskDate: null,
      scenarioRiskDate: D('2027-01-05'),
      affectedCommitments: [
        {
          sourceId: 'rent-occ',
          type: 'COMMITMENT',
          amount: 100_000n,
          date: D('2027-01-05'),
        },
      ],
    });
  });

  it('the baseline is unchanged by the scenario (spec §22.4)', () => {
    const before = simulate(input, [], ctx, DEFAULT_ASSUMPTIONS).baseline;
    const { baseline } = simulate(input, [phone], ctx, DEFAULT_ASSUMPTIONS);
    expect(baseline).toEqual(before);
  });

  it('is reproducible', () => {
    expect(simulate(input, [phone], ctx, DEFAULT_ASSUMPTIONS)).toEqual(
      simulate(input, [phone], ctx, DEFAULT_ASSUMPTIONS),
    );
  });

  it('a delayed salary that leaves the horizon removes its income', () => {
    const { scenario } = simulate(
      input,
      [
        {
          type: 'INCOME_DELAY',
          delayDays: 10,
          parameters: { expectedIncomeId: 'salary' },
        },
      ],
      ctx,
      DEFAULT_ASSUMPTIONS,
    );
    expect(scenario.points.at(-1)!.projectedBalance).toBe(20_000n);
  });

  it('a small purchase that stays above the buffer breaches nothing', () => {
    const { baseline, scenario } = simulate(
      input,
      [{ ...phone, amount: 5_000n }],
      ctx,
      DEFAULT_ASSUMPTIONS,
    );
    expect(compareWithBaseline(baseline, scenario, 10_000n)).toMatchObject({
      difference: -5_000n,
      safetyBufferBreached: false,
      affectedCommitments: [],
    });
  });

  it('explains its assumptions in plain language', () => {
    expect(scenarioAssumptions([phone], DEFAULT_ASSUMPTIONS, 'GHS')).toEqual([
      'GHS 800.00 is spent on 2027-01-02.',
      'Existing expected income remains unchanged.',
      'Only expected income with HIGH confidence or better is counted.',
    ]);
  });
});
