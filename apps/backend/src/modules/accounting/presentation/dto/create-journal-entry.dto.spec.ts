import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateJournalEntryDto } from './create-journal-entry.dto.js';

const A = '8f6c2b1e-4a2d-4c3b-9e1f-2a7d5c6b8e90';
const B = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';

const valid = {
  description: 'Lunch',
  entryDate: '2026-12-26T12:30:00Z',
  currency: 'GHS',
  lines: [
    { ledgerAccountId: A, debitAmount: '2550', currency: 'GHS' },
    { ledgerAccountId: B, creditAmount: '2550', currency: 'GHS' },
  ],
};

async function errors(input: object) {
  const result = await validate(plainToInstance(CreateJournalEntryDto, input));
  const flat = (e: (typeof result)[number], prefix = ''): string[] => [
    ...(e.constraints ? [`${prefix}${e.property}`] : []),
    ...(e.children ?? []).flatMap((c) => flat(c, `${prefix}${e.property}.`)),
  ];
  return result.flatMap((e) => flat(e));
}

describe('CreateJournalEntryDto', () => {
  it('accepts a valid entry', async () => {
    expect(await errors(valid)).toEqual([]);
  });

  it.each([
    ['a missing date', { entryDate: undefined }, 'entryDate'],
    ['a malformed date', { entryDate: '26/12/2026' }, 'entryDate'],
    [
      'an over-long description',
      { description: 'x'.repeat(501) },
      'description',
    ],
    ['a single line', { lines: [valid.lines[0]] }, 'lines'],
    ['no lines', { lines: [] }, 'lines'],
  ])('rejects %s', async (_label, patch, field) => {
    expect(await errors({ ...valid, ...patch })).toContain(field);
  });

  it.each([
    ['a decimal amount', { debitAmount: '25.50' }, 'debitAmount'],
    ['a negative amount', { debitAmount: '-1' }, 'debitAmount'],
    ['a numeric amount', { debitAmount: 2550 }, 'debitAmount'],
    ['a bad ledger id', { ledgerAccountId: 'cash' }, 'ledgerAccountId'],
    ['a bad currency', { currency: 'ghs' }, 'currency'],
  ])('rejects a line with %s', async (_label, patch, field) => {
    const lines = [{ ...valid.lines[0], ...patch }, valid.lines[1]];
    expect(await errors({ ...valid, lines })).toContain(`lines.0.${field}`);
  });
});
