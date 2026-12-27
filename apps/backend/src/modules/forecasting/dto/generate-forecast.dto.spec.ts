import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { GenerateForecastDto } from './generate-forecast.dto.js';

const errors = (body: object) =>
  validateSync(plainToInstance(GenerateForecastDto, body), {
    whitelist: true,
    forbidNonWhitelisted: true,
  })
    .map((e) => e.property)
    .sort();

describe('GenerateForecastDto', () => {
  it('accepts the spec example and an empty body', () => {
    expect(
      errors({
        horizonDays: 30,
        currency: 'GHS',
        granularity: 'DAILY',
        includeExpectedIncome: true,
        includePlannedExpenses: true,
      }),
    ).toEqual([]);
    expect(errors({})).toEqual([]);
  });

  it('rejects unsupported values', () => {
    expect(
      errors({
        horizonDays: 45,
        currency: 'ghs',
        granularity: 'HOURLY',
        includeExpectedIncome: 'yes',
        minimumIncomeConfidence: 'SURE',
        incomeDelayDays: 91,
        excludeIncomeIds: ['nope'],
        extra: 1,
      }),
    ).toEqual(
      [
        'horizonDays',
        'currency',
        'granularity',
        'includeExpectedIncome',
        'minimumIncomeConfidence',
        'incomeDelayDays',
        'excludeIncomeIds',
        'extra',
      ].sort(),
    );
  });
});
