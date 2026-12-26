import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateIncomeSourceDto } from './create-income-source.dto.js';

const valid = {
  name: 'Full-time Employment',
  frequency: 'MONTHLY',
  expectedAmount: '500000',
  currency: 'GHS',
};

const invalid = async (input: object) =>
  (await validate(plainToInstance(CreateIncomeSourceDto, input))).map(
    (e) => e.property,
  );

describe('CreateIncomeSourceDto (Task 3.2.1)', () => {
  it('accepts a regular source', async () => {
    expect(await invalid(valid)).toEqual([]);
  });

  it('accepts an irregular source with no typical amount', async () => {
    expect(
      await invalid({
        name: 'Trading',
        frequency: 'IRREGULAR',
        currency: 'GHS',
      }),
    ).toEqual([]);
  });

  it('trims the name', () => {
    expect(
      plainToInstance(CreateIncomeSourceDto, { ...valid, name: '  Job ' }).name,
    ).toBe('Job');
  });

  it.each([
    ['a blank name', { name: '   ' }, 'name'],
    ['a long name', { name: 'x'.repeat(101) }, 'name'],
    ['an unknown frequency', { frequency: 'FORTNIGHTLY' }, 'frequency'],
    ['a zero amount', { expectedAmount: '0' }, 'expectedAmount'],
    ['a decimal amount', { expectedAmount: '5000.00' }, 'expectedAmount'],
    ['a numeric amount', { expectedAmount: 500000 }, 'expectedAmount'],
    ['a bad currency', { currency: 'cedi' }, 'currency'],
  ])('rejects %s', async (_label, patch, field) => {
    expect(await invalid({ ...valid, ...patch })).toEqual([field]);
  });
});
