import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { AssessAffordabilityDto } from './assess-affordability.dto.js';

const errors = (body: object) =>
  validateSync(plainToInstance(AssessAffordabilityDto, body), {
    whitelist: true,
    forbidNonWhitelisted: true,
  })
    .map((e) => e.property)
    .sort((a, b) => a.localeCompare(b));

describe('AssessAffordabilityDto (7.1.1)', () => {
  it('accepts the spec example and the minimal request', () => {
    expect(
      errors({
        purchaseAmount: '80000',
        currency: 'GHS',
        purchaseDate: '2026-12-20',
        description: 'New smartphone',
        horizonDays: 30,
      }),
    ).toEqual([]);
    expect(errors({ purchaseAmount: '1' })).toEqual([]);
  });
  it('rejects bad fields', () => {
    expect(
      errors({
        purchaseAmount: '0',
        currency: 'ghs',
        purchaseDate: '20-12-2026',
        horizonDays: 45,
        extra: 1,
      }),
    ).toEqual([
      'currency',
      'extra',
      'horizonDays',
      'purchaseAmount',
      'purchaseDate',
    ]);
    expect(errors({})).toEqual(['purchaseAmount']);
  });
});
