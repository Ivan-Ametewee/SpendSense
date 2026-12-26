import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  CreateTransactionDto,
  CreateTransferDto,
} from './create-transaction.dto.js';

const A = '8f6c2b1e-4a2d-4c3b-9e1f-2a7d5c6b8e90';
const B = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';

async function invalidFields<T extends object>(
  cls: new () => T,
  input: object,
) {
  return (await validate(plainToInstance(cls, input))).map((e) => e.property);
}

describe('CreateTransactionDto', () => {
  const valid = {
    accountId: A,
    categoryId: B,
    type: 'EXPENSE',
    amount: '15000',
    currency: 'GHS',
    description: 'Transport',
    transactionDate: '2026-12-19T10:30:00Z',
    source: 'MANUAL',
  };

  it.each([
    ['a full expense', valid],
    [
      'an income without optional fields',
      {
        accountId: A,
        type: 'INCOME',
        amount: '500000',
        currency: 'GHS',
        transactionDate: '2026-12-19T10:30:00Z',
      },
    ],
  ])('accepts %s', async (_label, input) => {
    expect(await invalidFields(CreateTransactionDto, input)).toEqual([]);
  });

  it.each([
    ['a zero amount', { amount: '0' }, 'amount'],
    ['a negative amount', { amount: '-15000' }, 'amount'],
    ['a decimal amount', { amount: '150.00' }, 'amount'],
    ['a numeric amount', { amount: 15000 }, 'amount'],
    ['a leading-zero amount', { amount: '015' }, 'amount'],
    ['a transfer type', { type: 'TRANSFER' }, 'type'],
    ['an adjustment type', { type: 'ADJUSTMENT' }, 'type'],
    ['a server-only source', { source: 'SYSTEM' }, 'source'],
    ['a bad account id', { accountId: 'wallet' }, 'accountId'],
    ['a bad category id', { categoryId: 'food' }, 'categoryId'],
    ['a bad date', { transactionDate: 'yesterday' }, 'transactionDate'],
    ['a long description', { description: 'x'.repeat(501) }, 'description'],
    ['a lowercase currency', { currency: 'ghs' }, 'currency'],
  ])('rejects %s', async (_label, patch, field) => {
    expect(
      await invalidFields(CreateTransactionDto, { ...valid, ...patch }),
    ).toEqual([field]);
  });
});

describe('CreateTransferDto', () => {
  const valid = {
    sourceAccountId: A,
    destinationAccountId: B,
    amount: '50000',
    currency: 'GHS',
    description: 'Transfer to bank',
    transactionDate: '2026-12-19T10:30:00Z',
  };

  it('accepts a valid transfer', async () => {
    expect(await invalidFields(CreateTransferDto, valid)).toEqual([]);
  });

  it.each([
    ['a missing source', { sourceAccountId: undefined }, 'sourceAccountId'],
    [
      'a bad destination',
      { destinationAccountId: 'x' },
      'destinationAccountId',
    ],
    ['a zero amount', { amount: '0' }, 'amount'],
    ['a missing date', { transactionDate: undefined }, 'transactionDate'],
  ])('rejects %s', async (_label, patch, field) => {
    expect(
      await invalidFields(CreateTransferDto, { ...valid, ...patch }),
    ).toEqual([field]);
  });
});
